export interface GlossaryEntry {
  term: string;
  plain: string; // Zero-jargon explanation of what this is
  inExam?: string; // Application to the virtual memory exercises
}

/**
 * Plain-English glossary covering OS, RISC-V, xv6, and virtual memory terms,
 * flag, register, function, test, and address pattern.
 */
const ENTRIES: { keys: string[]; entry: GlossaryEntry }[] = [
  // Core Virtual Memory Foundations
  {
    keys: ['va', 'virtual address', 'virtual memory', 'virtual', 'dstva', 'va0', 'faulting va'],
    entry: {
      term: 'VA (Virtual Address)',
      plain: 'The private address a program thinks it is using (starting from 0x0000). Every process gets its own virtual address space so two processes can both use 0x3000 without colliding.',
      inExam: 'The CPU translates every VA → PA using the process’s page table. In RISC-V Sv39, VAs are 39 bits wide (max 256 GB).',
    },
  },
  {
    keys: ['pa', 'pa0', 'physical address', 'physical ram', 'physical memory', 'physical frame', 'physical page', 'ram'],
    entry: {
      term: 'PA (Physical Address / RAM)',
      plain: 'The actual hardware location inside real RAM chips. In xv6, physical RAM runs from 0x80000000 (KERNBASE) to 0x88000000 (PHYSTOP) — 128 MB total.',
      inExam: 'COW fork makes Parent and Child VAs point to the SAME PA until one of them writes.',
    },
  },
  {
    keys: ['page', 'pages', 'frame', 'frames', '4 kb', '4kb', '4096', 'pgsize'],
    entry: {
      term: 'Page / Physical Frame (4 KB = 4096 bytes)',
      plain: 'Instead of tracking RAM one byte at a time, the OS slices memory into fixed 4,096-byte (4 KB) chunks. A virtual chunk is a "page"; a physical RAM chunk is a "frame".',
      inExam: 'PGSIZE = 4096 (0x1000). A 2 MB superpage replaces 512 normal 4 KB pages.',
    },
  },
  {
    keys: ['page table', 'page tables', 'pagetable', 'pagetable_t', 'pt'],
    entry: {
      term: 'Page Table',
      plain: 'A per-process lookup map stored in kernel memory that translates Virtual Addresses → Physical RAM Addresses and holds Read/Write/Execute permissions.',
      inExam: 'RISC-V Sv39 uses a 3-level tree (L2 → L1 → L0), where each table fits in one 4 KB page (512 entries × 8 bytes).',
    },
  },
  {
    keys: ['pte', 'ptes', 'pte_t', '*pte'],
    entry: {
      term: 'PTE (Page Table Entry)',
      plain: 'One 64-bit row inside a page table. Its upper bits hold the Physical Page Number (PPN) and its lowest 10 bits hold flags (V, R, W, X, U, and RSW software bits 8–9).',
      inExam: 'PTE2PA(*pte) extracts the physical address; PTE_FLAGS(*pte) extracts the bottom 10 flag bits.',
    },
  },
  {
    keys: ['ppn', 'pa2pte', 'pte2pa', 'pte_flags'],
    entry: {
      term: 'PPN / PA2PTE / PTE2PA',
      plain: 'A Physical Page Number is a physical address with its bottom 12 offset bits shifted off. PA2PTE() packs a PA into a PTE; PTE2PA() unpacks the PA back out.',
      inExam: 'For a 2 MB superpage, PTE2PA(*pte) gives ONLY the 2 MB base address — walkaddr() must add the 4 KB sub-page offset!',
    },
  },

  // PTE Flag Bits
  {
    keys: ['pte_v', 'flag-v', 'valid'],
    entry: {
      term: 'V / PTE_V (Valid bit, bit 0)',
      plain: '1 means this page table entry is active and points to real memory (or a lower-level table). 0 means unmapped — touching it causes a page fault.',
      inExam: 'Always check (*pte & PTE_V) before trusting any other bits in *pte.',
    },
  },
  {
    keys: ['pte_r', 'flag-r', 'readable', 'read-only', 'readonly'],
    entry: {
      term: 'R / PTE_R (Read bit, bit 1)',
      plain: '1 allows the CPU to read data from this page. A "read-only" page has R=1 and W=0 (like program code in TEXT).',
      inExam: 'In RISC-V Sv39, any Level-1 PTE with R, W, or X set is a 2 MB leaf superpage (not a pointer to L0).',
    },
  },
  {
    keys: ['pte_w', 'flag-w', 'w=0', 'w=1', 'writable', 'write'],
    entry: {
      term: 'W / PTE_W (Write bit, bit 2)',
      plain: '1 allows user code to modify bytes on this page. When W=0, the CPU hardware REFUSES any store instruction and immediately traps into the OS with scause = 15.',
      inExam: 'COW fork clears PTE_W on BOTH parent and child so whichever writes first triggers a fault and gets a private copy.',
    },
  },
  {
    keys: ['pte_x', 'flag-x', 'executable'],
    entry: {
      term: 'X / PTE_X (Execute bit, bit 3)',
      plain: '1 allows the CPU to run machine instructions stored in this page (set on TEXT code; 0 on HEAP data).',
    },
  },
  {
    keys: ['pte_u', 'flag-u', 'user-accessible', 'user mode', 'u-mode', 'user space'],
    entry: {
      term: 'U / PTE_U (User bit, bit 4) & User Mode',
      plain: '1 means normal user programs (U-mode) may access this page. 0 means kernel-only (like stack guard pages). User programs cannot edit page tables or touch kernel RAM directly.',
      inExam: 'cowfault() and copyout() MUST verify (*pte & PTE_U) so user code cannot trick the kernel into copying kernel/guard pages.',
    },
  },
  {
    keys: ['pte_cow', 'flag-cow', 'cow', 'cow=1', 'cow=0', 'copy-on-write', 'rsw', 'pte_shared', 'pte_c', '1l << 8', 'bit 8'],
    entry: {
      term: 'PTE_COW / RSW Bit 8 (Copy-on-Write Tag)',
      plain: 'A custom software flag stored in bit 8 of a PTE (RISC-V reserves bits 8–9 "RSW" for OS software — hardware ignores them). It marks pages whose W bit was cleared ONLY for COW sharing.',
      inExam: 'Without PTE_COW, the kernel couldn’t tell a legal COW write apart from an illegal write to read-only TEXT code! Only set it when PTE_W was originally 1.',
    },
  },
  {
    keys: ['pte_d', 'dirty', 'pte_g', 'global'],
    entry: {
      term: 'PTE_D (Dirty) / PTE_G (Global)',
      plain: 'Hardware-defined PTE bits: Dirty (bit 7) is set by hardware on writes; Global (bit 5) keeps mappings in TLB across switches. Do NOT hijack these for COW — use RSW bit 8.',
    },
  },

  // Processes & Memory Segments
  {
    keys: ['p1', 'parent', 'process'],
    entry: {
      term: 'Process / Parent (P1)',
      plain: 'A running program with its own private virtual address space (page table), registers, and stack. When P1 calls fork(), it creates a clone called Child (P2).',
    },
  },
  {
    keys: ['p2', 'child', 'sibling'],
    entry: {
      term: 'Child Process (P2)',
      plain: 'The new process created by fork(). Immediately after fork(), P2 must see an exact copy of P1’s memory — and later writes by P1 or P2 must stay completely isolated from each other.',
    },
  },
  {
    keys: ['text', 'text segment', 'main()', 'code'],
    entry: {
      term: 'TEXT Segment (Program Code)',
      plain: 'The pages holding your compiled instructions (like main()). Mapped read-only + executable (R=1, X=1, W=0) from the start.',
      inExam: 'CRITICAL TRAP: TEXT was originally read-only (W=0), so uvmcopy() MUST NOT set PTE_COW on it! Writing to TEXT must still kill the process.',
    },
  },
  {
    keys: ['heap', 'buf', 'buf[0]', 'buf[]', 'stack'],
    entry: {
      term: 'HEAP / Writable Data Page',
      plain: 'Writable memory holding variables, buffers (like buf[]), and dynamic memory grown by sbrk(). Starts with W=1, so COW fork changes it to W=0 + COW=1.',
    },
  },
  {
    keys: ['xv6', 'kernel', 'supervisor mode', 'supervisor', 's-mode', 'kernel mode'],
    entry: {
      term: 'xv6 Kernel / Supervisor Mode (S-mode)',
      plain: 'xv6 is MIT’s teaching RISC-V operating system. The kernel runs in privileged Supervisor Mode (S-mode) with direct access to physical RAM, page tables, and hardware traps.',
      inExam: 'Because copyout() runs in S-mode writing straight to physical RAM, user-mode page faults do NOT fire — copyout() must invoke cowfault() manually!',
    },
  },

  // Core COW Functions & System Calls
  {
    keys: ['fork', 'fork()'],
    entry: {
      term: 'fork() System Call',
      plain: 'Creates a child process with the same memory as the parent. Original xv6 copies every page immediately (slow + wastes RAM). COW fork shares all frames and delays copying until a write.',
      inExam: 'Calls uvmcopy(parent->pagetable, child->pagetable, sz).',
    },
  },
  {
    keys: ['exec', 'exec()'],
    entry: {
      term: 'exec() System Call',
      plain: 'Replaces a process’s entire memory with a brand-new program. Because children usually call exec() right after fork(), eagerly copying all of the parent’s RAM on fork() is mostly wasted work.',
    },
  },
  {
    keys: ['uvmcopy', 'uvmcopy()'],
    entry: {
      term: 'uvmcopy(old, new, sz)',
      plain: 'The kernel function in vm.c called by fork() to build the child’s page table. Under COW, it maps each parent PA directly into child, clears W & sets COW if W was set, and increments refcount.',
      inExam: 'Must clear PTE_W on BOTH parent and child. If it fails midway, uvmunmap() cleans up the child’s partial mappings.',
    },
  },
  {
    keys: ['ref', 'refcount', 'refcounts', 'reference count', 'kmem.ref', 'krefinc', 'krefcnt', 'inc_pgref', 'get_ref', 'drop_ref', 'pa2idx'],
    entry: {
      term: 'Reference Count (kmem.ref[])',
      plain: 'An integer counter per physical RAM frame tracking how many page tables currently map it. Indexed by (pa - KERNBASE) / 4096 and protected by kmem.lock.',
      inExam: 'kalloc() → 1 · fork() → +1 · kfree() → -1, and ONLY returns the frame to freelist when count reaches 0! At boot, freerange() sets ref=1 before kfree() so every free page lands at 0.',
    },
  },
  {
    keys: ['kalloc', 'kalloc()', 'kalloc.c'],
    entry: {
      term: 'kalloc() (4 KB Physical Page Allocator)',
      plain: 'Grabs one free 4 KB physical frame from kmem.freelist, sets its reference count to 1, and returns its physical address (or 0 if out of memory).',
      inExam: 'If kalloc() returns 0 during a COW fault (OOM), cowfault() returns -1 and the faulting process is killed.',
    },
  },
  {
    keys: ['kfree', 'kfree()', 'freelist', 'use-after-free'],
    entry: {
      term: 'kfree(pa)',
      plain: 'Drops one reference to physical frame pa under kmem.lock. If refcount is still > 0, returns immediately (another process still uses it!). Only when ref hits 0 does it fill with 0x01 junk and push onto freelist.',
      inExam: 'Never call kfree(old_pa) BEFORE kalloc() and memmove() succeed in cowfault()!',
    },
  },
  {
    keys: ['freerange', 'freerange()', 'kinit', 'kinit()'],
    entry: {
      term: 'kinit() & freerange()',
      plain: 'Runs once at boot to put all unused physical RAM onto the free list. Because kfree() panics if ref < 1, freerange() sets kmem.ref[idx] = 1 before calling kfree(p), dropping every free page cleanly to 0.',
      inExam: 'With 8 reserved superpages, kinit() only gives [end, SUPERBASE) to freerange() so kalloc() never hands out superpage memory.',
    },
  },
  {
    keys: ['panic', 'kernel panic'],
    entry: {
      term: 'panic() (Kernel Panic)',
      plain: 'An immediate fatal kernel halt triggered when an internal invariant breaks (e.g., kfree() seeing ref < 1, or walk() receiving va >= MAXVA). Unlike killing one user process, panic stops the whole OS.',
    },
  },

  // Traps & Page Fault Handling
  {
    keys: ['trap', 'traps', 'usertrap', 'usertrap()', 'trap.c'],
    entry: {
      term: 'Trap / usertrap()',
      plain: 'When a user instruction fails (like writing a W=0 page) or calls a syscall, the CPU pauses the user process, switches to Supervisor Mode, and runs kernel function usertrap() in trap.c.',
      inExam: 'In this COW implementation, usertrap() checks: else if (r_scause() == 15 && cowfault(p->pagetable, r_stval()) == 0). If cowfault() returns -1, it falls through to setkilled(p).',
    },
  },
  {
    keys: ['scause', 'r_scause', 'r_scause()', 'scause = 15', 'scause == 15', 'store page fault', 'store/amo', 'page fault'],
    entry: {
      term: 'scause (Trap Cause Register)',
      plain: 'A RISC-V hardware register holding a number explaining WHY the CPU trapped into the kernel.',
      inExam: 'MEMORIZE ALL THREE: 12 = Instruction page fault · 13 = Load (read) page fault · 15 = Store/AMO (write) page fault! (8 = syscall).',
    },
  },
  {
    keys: ['stval', 'r_stval', 'r_stval()'],
    entry: {
      term: 'stval (Trap Value Register)',
      plain: 'On a page fault, RISC-V hardware writes the EXACT offending Virtual Address into stval (e.g. 0x3000) so cowfault() knows which page to copy.',
      inExam: 'Don’t confuse stval (the bad memory address being accessed) with sepc (the PC of the instruction doing the access)!',
    },
  },
  {
    keys: ['sepc', 'epc'],
    entry: {
      term: 'sepc (Exception Program Counter)',
      plain: 'The address of the user instruction that faulted. For syscalls xv6 adds +4 to skip ecall, but for page faults sepc is NOT incremented — so when userret returns, the CPU retries the store on the newly writable page!',
    },
  },
  {
    keys: ['cowfault', 'cowfault()', 'resolve_cow'],
    entry: {
      term: 'cowfault(pagetable, va)',
      plain: 'Resolves a COW write fault: (1) reject if va >= MAXVA or !V or !U or !COW; (2) if ref==1, flip W=1 & clear COW in place (0 copies!); (3) else kalloc(), memmove(4096), update *pte with W=1 & ~COW, then kfree(old_pa) LAST.',
      inExam: 'Returns 0 on success, -1 on illegal write or OOM (telling usertrap to kill the process, or copyout to fail).',
    },
  },
  {
    keys: ['memmove', 'memmove()'],
    entry: {
      term: 'memmove(dst, src, n)',
      plain: 'Copies n bytes in RAM from src to dst. Used in cowfault() to copy 4096 bytes (or 2 MB for a superpage) into the newly allocated private frame before pointing the PTE to it.',
    },
  },
  {
    keys: ['maxva'],
    entry: {
      term: 'MAXVA (1L << 38 = 256 GB)',
      plain: 'The upper limit of valid user virtual addresses in xv6. Calling walk() with va >= MAXVA triggers panic("walk")!',
      inExam: 'Always guard `if (va >= MAXVA) return -1;` BEFORE calling walk() in cowfault() and copyout().',
    },
  },
  {
    keys: ['oom', 'setkilled', 'setkilled(p)', 'killed', 'exit(-1)', 'exit(0)'],
    entry: {
      term: 'OOM & setkilled(p) / exit(-1)',
      plain: 'When a user process makes an illegal write (to TEXT/unmapped memory) OR a COW fault runs out of free RAM (kalloc() == 0), usertrap() marks the process killed and it exits with status -1. Its parent/siblings survive.',
    },
  },

  // copyout & pipes
  {
    keys: ['copyout', 'copyout()'],
    entry: {
      term: 'copyout(pagetable, dstva, src, len)',
      plain: 'Kernel function that writes bytes FROM kernel memory INTO a user buffer (for example, when a program calls read() on a pipe or file).',
      inExam: 'CRITICAL EXAM TOPIC: copyout() runs in Supervisor Mode using physical addresses directly — so user-mode page faults NEVER fire! It must check !(*pte & PTE_W) → cowfault() → and RE-CALL walkaddr() to get the new PA!',
    },
  },
  {
    keys: ['copyin', 'copyin()', 'copyinstr'],
    entry: {
      term: 'copyin() / copyinstr()',
      plain: 'Kernel functions that READ data FROM user memory into the kernel (e.g., write() syscall). Because they only read without modifying memory, they do NOT need cowfault() — though they DO rely on walkaddr() supporting superpages!',
    },
  },
  {
    keys: ['pipe', 'read()', 'read(fds[0]', 'filetest'],
    entry: {
      term: 'pipe / read() / filetest',
      plain: 'In cowtest’s filetest, parent writes buf[0]=99, forks, and child calls read(pipe, buf, ...). Inside the kernel, read() calls copyout() to put bytes into child’s buf — testing whether copyout() splits the shared COW page!',
    },
  },

  // Sv39 & 2 MB Superpages
  {
    keys: ['sv39', 'l2', 'l1', 'l0', 'level 2', 'level 1', 'level-1', 'level 0', 'level-0', 'px'],
    entry: {
      term: 'RISC-V Sv39 3-Level Page Table (L2 → L1 → L0)',
      plain: 'A 39-bit virtual address splits into [L2: 9 bits][L1: 9 bits][L0: 9 bits][Offset: 12 bits]. PX(level, va) extracts the 9-bit index (0..511) at each level.',
      inExam: 'Normal 4 KB pages end at Level 0. 2 MB Superpages STOP EARLY at Level 1 — skipping Level 0 completely!',
    },
  },
  {
    keys: ['superpage', 'superpages', 'megapage', '2 mb', '2mb', 'superpgsize', 'mega_sz', 'mega_bytes', '512'],
    entry: {
      term: '2 MB Superpage (Megapage = 512 × 4 KB)',
      plain: 'A single Level-1 leaf PTE that maps one contiguous 2 MB (2,097,152-byte) block directly — replacing 512 individual 4 KB entries and eliminating the L0 page table.',
      inExam: '21-bit offset inside the superpage (2^21 = 2 MB). Dramatically reduces TLB misses on large heap allocations.',
    },
  },
  {
    keys: ['pte_leaf', 'is_leaf', 'leaf', 'leaf pte', 'branch', 'ps bit'],
    entry: {
      term: 'PTE_LEAF(pte) — RISC-V Leaf vs Branch Detection',
      plain: 'Unlike x86 (which uses a special PS bit), RISC-V uses the SAME PTE format at every level: if R=W=X=0 (with V=1), it is a branch pointer to the next table; if ANY of R, W, or X is 1, it is a LEAF mapping actual memory!',
      inExam: 'walk() MUST check `if (level == 1 && PTE_LEAF(*pte)) return pte;` or it will mistakenly treat 2 MB user data as an L0 page table!',
    },
  },
  {
    keys: ['walk', 'walk()', 'issuper', 'issuper()'],
    entry: {
      term: 'walk(pt, va, alloc) & issuper(pt, va)',
      plain: 'walk() traverses L2 → L1 → L0 and returns a pointer to the PTE for va. With superpages, walk() stops early at L1 if PTE_LEAF(*pte) is true. issuper() checks whether va is mapped by an L1 leaf.',
    },
  },
  {
    keys: ['walkaddr', 'walkaddr()'],
    entry: {
      term: 'walkaddr(pagetable, va)',
      plain: 'Translates a user VA into the physical base address of the 4 KB page containing va (returning 0 if unmapped or not PTE_U).',
      inExam: 'SUPERPAGE TRAP: For a superpage, PTE2PA(*pte) is the 2 MB base! walkaddr() MUST add `PGROUNDDOWN(va) - SUPERPGROUNDDOWN(va)` or every 4 KB page inside the superpage maps to offset 0!',
    },
  },
  {
    keys: ['pgrounddown', 'superpgrounddown', 'pgroundup', 'superpgroundup'],
    entry: {
      term: 'PGROUNDDOWN / SUPERPGROUNDDOWN / ROUNDUP',
      plain: 'Bitmask macros that round an address down/up to the nearest 4 KB (0x1000) or 2 MB (0x200000) multiple.',
      inExam: 'Example for 0x00405020: PGROUNDDOWN = 0x00405000, SUPERPGROUNDDOWN = 0x00400000, difference = +0x5000 (page 5 of 512).',
    },
  },
  {
    keys: ['sbrk', 'sbrk()', 'sys_sbrk', 'growproc', 'growproc()', 'uvmalloc', 'uvmalloc()', 'oldsz', 'newsz'],
    entry: {
      term: 'sbrk(n) → growproc() → uvmalloc()',
      plain: 'sbrk(n) grows (n > 0) or shrinks (n < 0) a process’s heap from oldsz to newsz = oldsz + n.',
      inExam: 'uvmalloc() creates a 2 MB superpage ONLY when `(a % 2MB) == 0 && a + 2MB <= newsz && superalloc() != 0`. And the loop MUST advance `a += SUPERPGSIZE - PGSIZE;` before `continue` (not +SUPERPGSIZE)!',
    },
  },
  {
    keys: ['mapsuper', 'mapsuper()', 'map_mega', 'mappages', 'mappages()'],
    entry: {
      term: 'mapsuper() vs mappages()',
      plain: 'mappages() installs 4 KB Level-0 PTEs. mapsuper() installs a 2 MB Level-1 leaf PTE (requiring 2 MB alignment for both VA and PA).',
      inExam: 'If an old empty L0 page table still sits at that L1 slot from earlier 4 KB allocations, mapsuper() verifies all 512 entries are invalid and kfree()s it before writing the L1 leaf.',
    },
  },
  {
    keys: ['nsuperpg', 'superbase', 'phystop', 'kernbase', 'superalloc', 'superalloc()', 'alloc_mega', 'supermem'],
    entry: {
      term: 'Reserved 2 MB Superpage Pool (NSUPERPG = 8)',
      plain: 'xv6 has 128 MB RAM (KERNBASE 0x80000000 .. PHYSTOP 0x88000000). We set aside the top 16 MB (8 × 2 MB starting at SUPERBASE = 0x87000000) for superalloc(), leaving 112 MB for 4 KB kalloc().',
      inExam: 'Why 8 and not 24? simpletest needs ~85.3 MB of 4 KB pages — reserving 24 superpages (48 MB) leaves only 80 MB and crashes simpletest!',
    },
  },
  {
    keys: ['superfree', 'superfree()', 'free_mega', 'superrefinc', 'superrefcnt'],
    entry: {
      term: 'superfree(pa) & Superpage Refcounts',
      plain: 'Just like kfree() for 4 KB pages, superfree() decrements supermem.ref[i] and only frees the 2 MB slot when ref reaches 0.',
      inExam: 'LOCK TRICK: When ref[i] == 1, superfree() releases supermem.lock BEFORE running the slow 2 MB memset(pa, 1, 2MB), while KEEPING ref[i] == 1 so another CPU’s superalloc() can’t steal slot i mid-wipe!',
    },
  },
  {
    keys: ['demote', 'demote()', 'uvmdealloc', 'uvmdealloc()', 'uvmunmap', 'uvmunmap()'],
    entry: {
      term: 'demote() & Partial Superpage Shrink',
      plain: 'Replaces one 2 MB Level-1 superpage with a brand-new Level-0 page table pointing to 512 private 4 KB pages holding a copy of the 2 MB data, then frees one superpage ref.',
      inExam: 'Triggered in TWO places: (1) sbrk(-n) shrinks into the middle of a superpage (otherwise uvmunmap panics!); (2) a COW superpage write faults when all 8 superpages are busy.',
    },
  },
  {
    keys: ['pgpte', 'pgpte()', 'sys_pgpte', 'superpg_test', 'supercheck'],
    entry: {
      term: 'pgpte(va) & superpg_test',
      plain: 'A test syscall used in these exercises that calls walk(p->pagetable, va, 0) and returns the raw 64-bit PTE value (*pte).',
      inExam: 'Because walk() stops at Level 1 for a superpage, pgpte() returns the EXACT SAME value for all 512 4 KB addresses inside a 2 MB superpage — and DIFFERENT values for 4 KB pages (or after demote())!',
    },
  },
  {
    keys: ['tlb', 'sfence.vma', 'sfence_vma', 'satp', 'trampoline.s', 'userret', 'uservec', 'shootdown', 'ipi', 'smp'],
    entry: {
      term: 'TLB & sfence.vma (Hardware Translation Cache)',
      plain: 'The TLB caches recent VA → PA translations inside each CPU core so the CPU doesn’t walk 3 page-table levels on every memory instruction. Editing a PTE in RAM does NOT automatically update the TLB!',
      inExam: 'Single-threaded xv6 works without explicit sfence.vma in uvmcopy/cowfault/demote ONLY because trampoline.S runs `sfence.vma zero, zero` around `csrw satp` on every userret(). Multi-threaded SMP would require TLB shootdown IPIs!',
    },
  },
  {
    keys: ['spinlock', 'lock', 'acquire', 'release', 'kmem.lock', 'memset'],
    entry: {
      term: 'Spinlock (acquire / release) & memset',
      plain: 'A spinlock ensures only one CPU modifies a shared structure (like kmem.ref[] or supermem.ref[]) at a time. Slow operations like memset(2MB) are done OUTSIDE the lock so other CPUs don’t stall.',
    },
  },
  {
    keys: ['simpletest', 'threetest', 'forkforktest', 'cowtest', 'usertests', 'sbrk8000'],
    entry: {
      term: 'cowtest & usertests',
      plain: 'The test programs used in these exercises: simpletest (allocates 2/3 of 128 MB RAM & forks), threetest (3 processes sharing/writing COW), filetest (pipe read/copyout), forkforktest (concurrent lock stress), superpg_test (2 MB mapping check).',
    },
  },
  {
    keys: ['128 mb', '85.3 mb', '85 mb', '42.7 mb', '16 mb', '112 mb'],
    entry: {
      term: 'xv6 Memory Budget (128 MB Total)',
      plain: 'QEMU runs xv6 with 128 MB physical RAM (32,768 4 KB pages). simpletest grabs 2/3 of RAM (~85.3 MB), leaving only ~42.7 MB — impossible to copy eagerly on fork(), which is why COW is mandatory.',
    },
  },
];

// Fast normalized lookup map
const LOOKUP = new Map<string, GlossaryEntry>();
for (const item of ENTRIES) {
  for (const k of item.keys) {
    LOOKUP.set(k.toLowerCase(), item.entry);
  }
}

/**
 * Look up any explicit data-gloss key, hovered word, surrounding 2-word phrase, or hex address.
 */
export function lookupGlossary(raw: string, phrase?: string): GlossaryEntry | null {
  const tryKey = (k: string): GlossaryEntry | null => {
    const clean = k
      .trim()
      .toLowerCase()
      .replace(/^[("'[*`&!~]+/, '')
      .replace(/[)"'.,;:!?*`]+$/, '');
    if (!clean) return null;
    if (LOOKUP.has(clean)) return LOOKUP.get(clean)!;
    // Strip trailing () for C function calls like uvmcopy(old, new)
    const noParens = clean.replace(/\(.*$/, '');
    if (noParens && LOOKUP.has(noParens)) return LOOKUP.get(noParens)!;
    // Strip array index like buf[0] or ref[i]
    const noBracket = noParens.replace(/\[.*$/, '');
    if (noBracket && LOOKUP.has(noBracket)) return LOOKUP.get(noBracket)!;
    return null;
  };

  if (phrase) {
    const hitPhrase = tryKey(phrase);
    if (hitPhrase) return hitPhrase;
  }
  const hit = tryKey(raw);
  if (hit) return hit;

  // Dynamic hex address explainer so hovering ANY 0x... address tells you what it represents!
  const hexMatch = raw.match(/0x[0-9a-fA-F]+/);
  if (hexMatch) {
    const hex = hexMatch[0];
    const val = parseInt(hex, 16);
    if (val >= 0x87000000 && val < 0x88000000) {
      return {
        term: `${hex} (Superpage Physical RAM)`,
        plain: 'A physical RAM address inside the top 16 MB reserved superpage pool (SUPERBASE 0x87000000 .. PHYSTOP 0x88000000).',
        inExam: 'Managed exclusively by superalloc()/superfree() — passing this address to kfree() causes a panic.',
      };
    }
    if (val >= 0x80000000 && val <= 0x88000000) {
      return {
        term: `${hex} (Physical RAM Address)`,
        plain: 'A real hardware address inside xv6’s 128 MB physical RAM (KERNBASE 0x80000000 .. PHYSTOP 0x88000000).',
        inExam: 'Indexed in the refcount array via PA2IDX(pa) = (pa - KERNBASE) / 4096.',
      };
    }
    if (val === 0) {
      return {
        term: `${hex} (Virtual Address 0 — TEXT start)`,
        plain: 'Page 0 of a user process’s virtual address space, where compiled read-only executable program code (TEXT) starts.',
        inExam: 'Mapped R=1, X=1, W=0, COW=0. Writing here MUST kill the process.',
      };
    }
    if (val >= 0x200000 && val % 0x200000 === 0) {
      return {
        term: `${hex} (2 MB-Aligned Virtual Address)`,
        plain: `An exact multiple of 2 MB (0x200000 = ${val / 0x200000} × 2 MB). A 2 MB superpage can ONLY start at an address like this.`,
        inExam: 'uvmalloc() checks (a % SUPERPGSIZE) == 0 && a + SUPERPGSIZE <= newsz before mapping a superpage here.',
      };
    }
    if (val < 0x80000000) {
      return {
        term: `${hex} (User Virtual Address)`,
        plain: 'A virtual address inside a process’s private address space. The process’s page table translates this VA into a physical RAM address (0x80000000+).',
      };
    }
  }

  return null;
}
