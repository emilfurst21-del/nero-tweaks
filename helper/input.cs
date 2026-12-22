// Macro helper: listens for the triggers the app sends on stdin, plays the steps and filters accidental double clicks.
// Never stores, logs or reports what you type. Ends when the app closes. Built by build.js with the C# 5 compiler in Windows.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Threading;

static class NeroInput
{
    [StructLayout(LayoutKind.Sequential)] struct MOUSEINPUT { public int dx, dy; public int data; public uint flags, time; public IntPtr extra; }
    [StructLayout(LayoutKind.Sequential)] struct KEYBDINPUT { public ushort vk, scan; public uint flags, time; public IntPtr extra; }
    [StructLayout(LayoutKind.Explicit)] struct UNION { [FieldOffset(0)] public MOUSEINPUT mi; [FieldOffset(0)] public KEYBDINPUT ki; }
    [StructLayout(LayoutKind.Sequential)] struct INPUT { public uint type; public UNION u; }
    [StructLayout(LayoutKind.Sequential)] struct KBHOOK { public uint vk, scan, flags, time; public IntPtr extra; }
    [StructLayout(LayoutKind.Sequential)] struct MSHOOK { public int x, y; public uint data, flags, time; public IntPtr extra; }
    [StructLayout(LayoutKind.Sequential)] struct MSG { public IntPtr hwnd; public uint message; public IntPtr w, l; public uint time; public int x, y; }
    [StructLayout(LayoutKind.Sequential)] struct PAD { public uint packet; public ushort buttons; public byte lt, rt; public short lx, ly, rx, ry; }
    delegate IntPtr Hook(int code, IntPtr w, IntPtr l);
    [DllImport("user32.dll", SetLastError = true)] static extern IntPtr SetWindowsHookEx(int id, Hook f, IntPtr mod, uint thread);
    [DllImport("user32.dll")] static extern IntPtr CallNextHookEx(IntPtr h, int code, IntPtr w, IntPtr l);
    [DllImport("user32.dll")] static extern int GetMessage(out MSG m, IntPtr h, uint a, uint b);
    [DllImport("user32.dll", SetLastError = true)] static extern uint SendInput(uint n, INPUT[] i, int size);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern IntPtr GetModuleHandle(string n);
    [DllImport("winmm.dll")] static extern uint timeBeginPeriod(uint ms);
    [DllImport("xinput1_4.dll")] static extern uint XInputGetState(uint i, out PAD s);

    // own events carry this mark, so a macro can never trigger itself
    static readonly IntPtr MARK = new IntPtr(0x4E45524F);

    class Step { public char k; public int a, b; }
    class Macro
    {
        public string id, mode; public char type; public int code, gap; public bool block, held, stop, busy; public Step[] steps, release;
    }
    static volatile Macro[] macros = new Macro[0];
    static volatile bool on;
    static volatile int filterMs, filterMask;
    static readonly object gate = new object(), outGate = new object();
    static readonly HashSet<int> blockedKeys = new HashSet<int>();
    static readonly bool[] blockedButtons = new bool[6], dropUp = new bool[6];
    static readonly uint[] lastUp = new uint[6];
    static readonly HashSet<int> keysDown = new HashSet<int>();
    static Hook kh, mh;

    static void Say(string s) { lock (outGate) { Console.Out.WriteLine(s); Console.Out.Flush(); } }

    static void Main()
    {
        timeBeginPeriod(1);
        kh = OnKey; mh = OnMouse;
        IntPtr mod = GetModuleHandle(null);
        if (SetWindowsHookEx(13, kh, mod, 0) == IntPtr.Zero || SetWindowsHookEx(14, mh, mod, 0) == IntPtr.Zero) { Say("error hook " + Marshal.GetLastWin32Error()); return; }
        Background(ReadLines, ThreadPriority.Normal); Background(PollPads, ThreadPriority.Normal);
        Say("ready");
        MSG m; while (GetMessage(out m, IntPtr.Zero, 0, 0) > 0) { }
    }
    static void Background(ThreadStart f, ThreadPriority p) { Thread t = new Thread(f); t.IsBackground = true; t.Priority = p; t.Start(); }

    // ---------- commands from the app ----------
    static void ReadLines()
    {
        List<Macro> next = new List<Macro>(); string l;
        while ((l = Console.In.ReadLine()) != null)
        {
            try
            {
                string[] p = l.Trim().Split(' ');
                if (p[0] == "begin") next = new List<Macro>();
                else if (p[0] == "macro") { Macro m = new Macro(); m.id = p[1]; m.mode = p[2]; m.type = p[3][0]; m.code = int.Parse(p[4]); m.gap = Math.Max(1, int.Parse(p[5])); m.block = p[6] == "1"; m.steps = Parse(p[7]); m.release = Parse(p[8]); next.Add(m); }
                else if (p[0] == "commit") { StopAll(); macros = next.ToArray(); Say("loaded " + macros.Length); }
                else if (p[0] == "on") { on = p[1] == "1"; if (!on) StopAll(); Say("state " + (on ? "on" : "off")); }
                else if (p[0] == "filter") { filterMs = int.Parse(p[1]); filterMask = int.Parse(p[2]); }
                else if (p[0] == "test") { foreach (Macro m in macros) if (m.id == p[1]) { Macro t = m; Background(delegate { Test(t); }, ThreadPriority.AboveNormal); } }
                else if (p[0] == "stop") StopAll();
            }
            catch (Exception e) { Say("error " + e.GetType().Name); }
        }
        StopAll(); Thread.Sleep(60); Environment.Exit(0);
    }
    static Step[] Parse(string s)
    {
        List<Step> r = new List<Step>(); if (s == "-") return r.ToArray();
        foreach (string x in s.Split(',')) { string[] p = x.Split(':'); Step t = new Step(); t.k = p[0][0]; t.a = int.Parse(p[1]); t.b = p.Length > 2 ? int.Parse(p[2]) : 0; r.Add(t); }
        return r.ToArray();
    }

    // ---------- playing ----------
    static void StopAll() { foreach (Macro m in macros) lock (m) { m.stop = true; m.held = false; } }
    static void Pressed(Macro m)
    {
        lock (m)
        {
            if (m.busy) { if (m.mode == "toggle") m.stop = true; else m.held = true; return; }
            m.busy = true; m.stop = false; m.held = true;
        }
        Background(delegate { Play(m); }, ThreadPriority.AboveNormal);
    }
    static void Play(Macro m)
    {
        List<Step> down = new List<Step>(); Say("run " + m.id);
        try
        {
            do { Run(m, m.steps, down); if (m.mode == "hold" || m.mode == "toggle") Wait(m, m.gap); }
            while (!m.stop && (m.mode == "toggle" || (m.mode == "hold" && m.held)));
            if (m.mode == "keep") while (m.held && !m.stop) Thread.Sleep(1);
            if (!m.stop) Run(m, m.release, down);
        }
        finally { Lift(down); lock (m) m.busy = false; Say("end " + m.id); }
    }
    static void Test(Macro m)
    {
        lock (m) { if (m.busy) return; m.busy = true; m.stop = false; }
        List<Step> down = new List<Step>(); Say("run " + m.id);
        try { Run(m, m.steps, down); if (!m.stop) Run(m, m.release, down); }
        finally { Lift(down); lock (m) m.busy = false; Say("end " + m.id); }
    }
    // whatever a macro still holds down is let go when it ends or is stopped
    static void Lift(List<Step> down) { foreach (Step s in down) if (s.k == 'K') Key(s.a, false); else Button(s.a, false); down.Clear(); }
    static void Run(Macro m, Step[] steps, List<Step> down)
    {
        foreach (Step s in steps)
        {
            if (m.stop) return;
            switch (s.k)
            {
                case 'K': Key(s.a, true); down.Add(s); break;
                case 'k': Key(s.a, false); down.RemoveAll(delegate (Step x) { return x.k == 'K' && x.a == s.a; }); break;
                case 'B': Button(s.a, true); down.Add(s); break;
                case 'b': Button(s.a, false); down.RemoveAll(delegate (Step x) { return x.k == 'B' && x.a == s.a; }); break;
                case 'm': Mouse(1, s.a, s.b, 0); break;
                case 's': Mouse(0x800, 0, 0, s.a * 120); break;
                case 'd': Wait(m, s.a); break;
            }
        }
    }
    static void Wait(Macro m, int ms)
    {
        Stopwatch w = Stopwatch.StartNew();
        while (!m.stop) { double left = ms - w.Elapsed.TotalMilliseconds; if (left <= 0) return; if (left > 2.5) Thread.Sleep(left > 20 ? 10 : 1); else Thread.SpinWait(60); }
    }
    static void Key(int code, bool down)
    {
        INPUT[] i = new INPUT[1]; i[0].type = 1; i[0].u.ki.scan = (ushort)(code & 0xFF); i[0].u.ki.flags = 8u | (code > 0xFF ? 1u : 0u) | (down ? 0u : 2u); i[0].u.ki.extra = MARK;
        SendInput(1, i, Marshal.SizeOf(typeof(INPUT)));
    }
    static void Button(int b, bool down)
    {
        uint f = b == 1 ? 2u : b == 2 ? 8u : b == 3 ? 0x20u : 0x80u; if (!down) f <<= 1;
        Mouse(f, 0, 0, b == 4 ? 1 : b == 5 ? 2 : 0);
    }
    static void Mouse(uint flags, int x, int y, int data)
    {
        INPUT[] i = new INPUT[1]; i[0].type = 0; i[0].u.mi.dx = x; i[0].u.mi.dy = y; i[0].u.mi.data = data; i[0].u.mi.flags = flags; i[0].u.mi.extra = MARK;
        SendInput(1, i, Marshal.SizeOf(typeof(INPUT)));
    }

    // ---------- triggers ----------
    static bool Trigger(char type, int code, bool down)
    {
        bool block = false;
        foreach (Macro m in macros)
        {
            if (m.type != type || m.code != code) continue;
            if (down) { if (on) { Pressed(m); block |= m.block; } } else lock (m) m.held = false;
        }
        return block;
    }
    static IntPtr OnKey(int n, IntPtr w, IntPtr l)
    {
        if (n == 0)
        {
            KBHOOK k = (KBHOOK)Marshal.PtrToStructure(l, typeof(KBHOOK));
            if (k.extra != MARK && k.scan <= 0xFF)
            {
                bool down = (k.flags & 0x80) == 0; int code = (int)k.scan | ((k.flags & 1) != 0 && k.scan != 0x36 ? 0xE000 : 0);
                if (down && !keysDown.Contains(code))
                {
                    keysDown.Add(code);
                    if (k.vk == 0x78) { on = !on; if (!on) StopAll(); Say("state " + (on ? "on" : "paused")); }
                    else if (k.vk == 0x79) { on = false; StopAll(); Say("state stopped"); }
                    else if (Trigger('k', code, true)) blockedKeys.Add(code);
                }
                else if (!down) { keysDown.Remove(code); Trigger('k', code, false); if (blockedKeys.Remove(code)) return new IntPtr(1); }
                if (down && blockedKeys.Contains(code)) return new IntPtr(1);
            }
        }
        return CallNextHookEx(IntPtr.Zero, n, w, l);
    }
    static IntPtr OnMouse(int n, IntPtr w, IntPtr l)
    {
        int msg = w.ToInt32();
        if (n == 0 && msg != 0x200 && msg != 0x20A && msg != 0x20E)
        {
            MSHOOK s = (MSHOOK)Marshal.PtrToStructure(l, typeof(MSHOOK));
            int b = msg == 0x201 || msg == 0x202 ? 1 : msg == 0x204 || msg == 0x205 ? 2 : msg == 0x207 || msg == 0x208 ? 3 : msg == 0x20B || msg == 0x20C ? 3 + (int)(s.data >> 16) : 0;
            if (b > 0 && b < 6 && s.extra != MARK)
            {
                bool down = msg == 0x201 || msg == 0x204 || msg == 0x207 || msg == 0x20B;
                // shortcut: drops a second press, not a button that lets go while held; that would delay every release
                if (down && filterMs > 0 && (filterMask & (1 << b)) != 0 && lastUp[b] != 0 && s.time - lastUp[b] < filterMs) { dropUp[b] = true; Say("blocked " + b); return new IntPtr(1); }
                if (!down) { lastUp[b] = s.time; if (dropUp[b]) { dropUp[b] = false; return new IntPtr(1); } }
                if (down) { if (Trigger('m', b, true) && b != 1) { blockedButtons[b] = true; return new IntPtr(1); } }
                else { Trigger('m', b, false); if (blockedButtons[b]) { blockedButtons[b] = false; return new IntPtr(1); } }
            }
        }
        return CallNextHookEx(IntPtr.Zero, n, w, l);
    }
    static void PollPads()
    {
        uint was = 0;
        while (true)
        {
            bool need = false; foreach (Macro m in macros) if (m.type == 'p') need = true;
            if (!need) { was = 0; Thread.Sleep(250); continue; }
            uint now = 0; PAD s; bool any = false;
            try { for (uint i = 0; i < 4; i++) if (XInputGetState(i, out s) == 0) { any = true; now |= s.buttons; if (s.lt > 60) now |= 0x10000; if (s.rt > 60) now |= 0x20000; } }
            catch (DllNotFoundException) { return; }
            for (int b = 0; b < 18; b++) { uint f = 1u << b; if (((now ^ was) & f) != 0) Trigger('p', b, (now & f) != 0); }
            was = now; Thread.Sleep(any ? 2 : 500);
        }
    }
}
