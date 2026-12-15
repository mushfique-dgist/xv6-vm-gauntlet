import { Sector } from '../../engine/types';
import { COWTEST_DECODER_CHALLENGES } from './cowtestDecoder';

export const OS_A3_SECTORS: Sector[] = [
  {
    id: 'sec-0-basics',
    number: '00',
    title: 'Virtual Memory & PTE Basics',
    subtitle: 'Virtual vs Physical RAM · 4 KB pages · V/R/W/X/U/COW flags · VM roadmap',
    examWeightLabel: '3 min · Intro',
    estMinutes: 3,
    simulatorId: 'vm-basics',
    briefing: [],
    challenges: [],
  },
  {
    id: 'sec-1-cow-fork',
    number: '01',
    title: 'COW Fork & Reference Counting',
    subtitle: 'uvmcopy() · PTE_COW (RSW bit 8) · kalloc.c Refcounts',
    examWeightLabel: '~25 pts',
    estMinutes: 18,
    simulatorId: 'cow-memory',
    briefing: [
      {
        label: 'WHY IT EXISTS',
        text: 'Original xv6 fork() copies every page immediately. simpletest grabs 2/3 of 128 MB RAM (~85.3 MB) and fork() crashes with OOM.',
      },
      {
        label: 'THE MECHANISM',
        text: 'uvmcopy() maps parent PA directly into child, clears PTE_W & sets RSW bit 8 (PTE_COW) ONLY if PTE_W was originally set, and increments ref[pa].',
      },
      {
        label: 'THE REFCOUNT LAW',
        text: 'kalloc() sets ref=1, fork increments, kfree() decrements and pushes to freelist ONLY when ref hits 0. Boot freerange() sets ref=1 before calling kfree() so every free page ends at ref=0.',
      },
    ],
    challenges: [
      {
        id: 's1-q1-rsw',
        sectorId: 'sec-1-cow-fork',
        kind: 'select-one',
        points: 10,
        tag: 'Q1 · 10 PTS · ARCHITECTURE',
        title: 'Where does the COW flag live in a RISC-V Sv39 PTE?',
        prompt: 'To mark a page as copy-on-write without interfering with RISC-V hardware translation, which PTE bit(s) should store the COW flag?',
        options: [
          { id: 'd', label: 'Dirty bit (PTE_D, bit 7)', detail: 'Set automatically by hardware on writes' },
          { id: 'rsw', label: 'RSW bits (bits 8–9, e.g. 1L << 8)', detail: 'Reserved for Supervisor Software by the RISC-V spec' },
          { id: 'g', label: 'Global bit (PTE_G, bit 5)', detail: 'Controls TLB global retention across satp switches' },
          { id: 'u', label: 'User bit (PTE_U, bit 4)', detail: 'Controls U-mode accessibility' },
        ],
        correctId: 'rsw',
        whyItMatters: 'RISC-V explicitly reserves bits 8–9 (RSW) for OS software and ignores them in hardware. PTE_FLAGS(pte) = pte & 0x3FF preserves bits 0..9 automatically.',
      },
      {
        id: 's1-q2-uvmcopy-blanks',
        sectorId: 'sec-1-cow-fork',
        kind: 'code-blanks',
        points: 20,
        tag: 'Q2 · 20 PTS · PROMPT-RENAMED SYMBOLS',
        title: 'Fill the COW uvmcopy() loop (Use Prompt Symbols)',
        prompt: 'Use ONLY the prompt-defined symbol names below (not your own implementation names). Fill blanks (1), (2), and (3) in order.',
        examTrapWarning: 'Symbol rule: Use PTE_SHARED and inc_pgref (not PTE_COW or krefinc).',
        promptSymbols: [
          { name: 'PTE_SHARED', meaning: 'RSW bit 8 marking a COW page (replaces PTE_COW)' },
          { name: 'inc_pgref(pa)', meaning: 'Atomically increments physical page refcount (replaces krefinc)' },
          { name: 'mappages(pt, va, sz, pa, perm)', meaning: 'Maps pa at va in pt; returns 0 on success' },
        ],
        codeTemplate: `for(i = 0; i < sz; i += PGSIZE){
  if((pte = walk(old, i, 0)) == 0) panic("uvmcopy: pte");
  if((*pte & PTE_V) == 0) panic("uvmcopy: not present");
  if({{b1}}){
    *pte = {{b2}};
  }
  pa = PTE2PA(*pte);
  flags = PTE_FLAGS(*pte);
  if(mappages(new, i, PGSIZE, pa, flags) != 0)
    goto err;
  {{b3}};
}`,
        blanks: [
          {
            id: 'b1',
            label: '(1)',
            points: 5,
            accepted: ['*pte & PTE_W', '(*pte & PTE_W) != 0', '(*pte & PTE_W)'],
            displayAnswer: '*pte & PTE_W',
            quickChips: ['*pte & PTE_W', '*pte & PTE_V', '*pte & PTE_U', '*pte & PTE_SHARED'],
          },
          {
            id: 'b2',
            label: '(2)',
            points: 10,
            accepted: [
              '(*pte & ~PTE_W) | PTE_SHARED',
              '(*pte & ~PTE_W)|PTE_SHARED',
              'PTE_SHARED | (*pte & ~PTE_W)',
            ],
            displayAnswer: '(*pte & ~PTE_W) | PTE_SHARED',
            forbiddenSymbols: [
              { symbol: 'PTE_COW', reason: 'The prompt names the flag PTE_SHARED. Use that identifier for this exercise.' },
            ],
            quickChips: [
              '(*pte & ~PTE_W) | PTE_SHARED',
              '(*pte & ~PTE_W) | PTE_COW',
              '*pte | PTE_SHARED',
              '*pte & ~PTE_W',
            ],
          },
          {
            id: 'b3',
            label: '(3)',
            points: 5,
            accepted: ['inc_pgref(pa)', 'inc_pgref((void*)pa)', 'inc_pgref((void *)pa)'],
            displayAnswer: 'inc_pgref(pa)',
            forbiddenSymbols: [
              { symbol: 'krefinc', reason: 'Prompt defined inc_pgref(pa), NOT krefinc()!' },
              { symbol: 'kmem.ref', reason: 'Use the provided helper inc_pgref(pa), not internal kmem.ref.' },
            ],
            quickChips: ['inc_pgref(pa)', 'krefinc((void*)pa)', 'kalloc()', 'kfree((void*)pa)'],
          },
        ],
        whyItMatters: 'Notice we mutate *pte BEFORE reading flags = PTE_FLAGS(*pte), so BOTH parent and child get W=0 and PTE_SHARED=1, while originally read-only pages skip the if-block!',
      },
      {
        id: 's1-q3-readonly-why',
        sectorId: 'sec-1-cow-fork',
        kind: 'one-sentence',
        points: 10,
        tag: 'Q3 · 10 PTS · 1-SENTENCE EXPLANATION',
        title: 'Why must uvmcopy() NOT set PTE_COW on originally read-only pages?',
        prompt: 'Limit your answer to ONE sentence. Why must uvmcopy() check (*pte & PTE_W) before setting PTE_COW (instead of setting PTE_COW on all valid user pages)?',
        maxSentences: 1,
        requiredGroups: [
          { label: 'Read-only / text page', keywords: ['read-only', 'readonly', 'read only', 'text', 'not writable', '!pte_w', 'unwritable'] },
          { label: 'Write would allocate writable copy instead of killing', keywords: ['writable', 'copy', 'allocat', 'kill', 'fault', 'illegal', 'allowed'] },
        ],
        minGroups: 2,
        modelAnswer: 'Otherwise a write to an originally read-only page (such as the text segment) would be mistaken for a COW fault and silently given a writable copy instead of killing the process.',
        rubricNote: 'Full credit requires linking originally read-only pages to the consequence: a write would erroneously copy/make writable instead of killing the process.',
        whyItMatters: 'Hardware generates scause=15 for ANY store to a W=0 page. PTE_COW is the ONLY way cowfault() tells legal COW pages apart from illegal read-only writes.',
      },
    ],
  },

  {
    id: 'sec-2-fault-pipeline',
    number: '02',
    title: 'Store Fault & The Ref=1 Shortcut',
    subtitle: 'usertrap() · scause == 15 · stval · cowfault() · OOM Kill',
    examWeightLabel: '~25 pts',
    estMinutes: 18,
    simulatorId: 'fault-pipeline',
    briefing: [
      {
        label: 'THE TRAP SIGNATURE',
        text: 'Writing a W=0 page raises scause == 15 (Store/AMO page fault; 12=Instr, 13=Load) with the faulting VA in r_stval(). Check va < MAXVA BEFORE walk() or walk() panics!',
      },
      {
        label: 'THE 4 BRANCHES',
        text: 'cowfault() checks V & U & COW -> (1) if ref==1: just restore PTE_W & clear COW (no copy!); (2) else kalloc()+memmove()+install PTE+kfree(old); (3) if OOM or !COW: return -1 -> setkilled(p).',
      },
      {
        label: 'ORDER OF OPERATIONS',
        text: 'NEVER call kfree(old) before memmove() and kalloc() succeed! Otherwise an OOM double-frees on exit, or a sibling exiting wipes old with 0x01 junk mid-copy.',
      },
    ],
    challenges: [
      {
        id: 's2-q1-scause',
        sectorId: 'sec-2-fault-pipeline',
        kind: 'select-one',
        points: 10,
        tag: 'Q1 · 10 PTS · HARDWARE TRAP',
        title: 'Which RISC-V scause value fires on a write to a COW page?',
        prompt: 'A user process executes a store instruction to a mapped page with PTE_W == 0 and PTE_COW == 1. What value does r_scause() return in usertrap()?',
        options: [
          { id: '8', label: '8 (Environment call from U-mode)', detail: 'System call trap' },
          { id: '12', label: '12 (Instruction page fault)', detail: 'Fetching instruction from non-X / unmapped page' },
          { id: '13', label: '13 (Load page fault)', detail: 'Reading from non-R / unmapped page' },
          { id: '15', label: '15 (Store/AMO page fault)', detail: 'Writing to non-W / unmapped page' },
        ],
        correctId: '15',
        whyItMatters: 'Lock 12/13/15 cold: 12 = Instr, 13 = Load, 15 = Store/AMO. And the faulting virtual address is in r_stval() (NOT sepc, which holds the instruction PC!).',
      },
      {
        id: 's2-q4-cowfault-trace',
        sectorId: 'sec-2-fault-pipeline',
        kind: 'hex-trace',
        points: 20,
        tag: 'Q4 · 20 PTS · SIDE-BY-SIDE TRACE + 1-LINE FIX',
        title: 'Trace the Broken cowfault() Refcount & Patch the Bug',
        prompt: 'Parent P1 and Child P2 share VA 0x3000 backed by PA 0x80204000 (ref = 2, W=0, COW=1). Child P2 faults on VA 0x3000 while free memory is EXHAUSTED (kalloc() returns 0). Trace the BUGGY code below, then provide the 1-line fix.',
        examTrapWarning: 'PRE vs POST TRACE TRAP: Read the EXACT line asked! And NO hard-coded constants in the fix!',
        setupBanner: 'Initial: PA = 0x80204000 | ref[PA] = 2 | kalloc() == 0 (OOM) | P2 faults on VA 0x3000',
        leftTitle: 'Buggy cowfault(pt, va)',
        leftCode: `uint64 pa = PTE2PA(*pte);
kfree((void*)pa);              // <-- Line A
char *mem = kalloc();          // returns 0 (OOM!)
if(mem == 0)
  return -1;                   // <-- Line B
memmove(mem, (char*)pa, PGSIZE);
*pte = PA2PTE(mem) | flags;
return 0;`,
        rightTitle: 'Caller in usertrap() -> exit(-1)',
        rightCode: `if(r_scause() == 15 &&
   cowfault(p->pagetable, r_stval()) == 0){
  // handled
} else {
  setkilled(p);
}
if(killed(p))
  exit(-1); // calls uvmunmap -> kfree(0x80204000)!`,
        fields: [
          {
            id: 'f1',
            label: '(a)(i) ref[0x80204000] immediately at Line B (before exit(-1))',
            points: 5,
            accepted: ['1'],
            displayAnswer: '1',
            placeholder: 'integer refcount',
          },
          {
            id: 'f2',
            label: '(a)(ii) ref[0x80204000] AFTER killed Child P2 runs exit(-1) / uvmunmap()',
            points: 5,
            accepted: ['0'],
            displayAnswer: '0',
            placeholder: 'integer refcount',
          },
          {
            id: 'f3',
            label: '(b) Move Line A: after which exact statement must kfree((void*)pa) be placed? (write the statement that immediately precedes it)',
            points: 10,
            accepted: [
              '*pte = PA2PTE(mem) | flags',
              '*pte = PA2PTE(mem)|flags',
              'memmove(mem, (char*)pa, PGSIZE)',
            ],
            displayAnswer: '*pte = PA2PTE(mem) | flags;',
            forbiddenPatterns: [
              { pattern: '0x80204000', reason: 'Do not hard-code 0x80204000; reference the kernel code statement.' },
            ],
            placeholder: 'e.g. *pte = PA2PTE(mem) | flags;',
          },
        ],
        whyItMatters: 'Because Line A decremented ref (2->1) BEFORE kalloc() failed, P2 still mapped 0x80204000 when exit(-1) ran uvmunmap(), dropping ref 1->0 and FREEING Parent P1’s live page! Always call kfree(pa) ONLY AFTER kalloc() + memmove() + *pte update succeed.',
      },
      {
        id: 's2-q3-ref1-safe',
        sectorId: 'sec-2-fault-pipeline',
        kind: 'one-sentence',
        points: 10,
        tag: 'Q3 · 10 PTS · 1-SENTENCE EXPLANATION',
        title: 'Why is the refcnt == 1 shortcut safe in xv6 without holding a page-table lock?',
        prompt: 'Limit to ONE sentence. When cowfault() sees krefcnt(pa) == 1, why can it safely set PTE_W in place without another process incrementing the refcount concurrently?',
        maxSentences: 1,
        requiredGroups: [
          { label: 'Only this process maps pa / ref can only grow via fork', keywords: ['only', 'sole', 'fork', 'uvmcopy', 'single'] },
          { label: 'Single-threaded xv6 process cannot concurrently fork', keywords: ['single-thread', 'single thread', 'one thread', 'no other', 'cannot call fork', 'itself'] },
        ],
        minGroups: 2,
        modelAnswer: 'Because refcount can only increase when a process mapping the page calls fork(), and with ref == 1 only the currently faulting single-threaded xv6 process maps it.',
        rubricNote: 'Bonus exam insight: On a multi-threaded OS, this WOULD be a TOCTOU race because another thread in the same process could fork() simultaneously!',
        whyItMatters: 'This single-threaded concurrency invariant explains why ref == 1 can be reclaimed without an extra page-table lock.',
      },
    ],
  },

  {
    id: 'sec-3-copyout-backdoor',
    number: '03',
    title: 'Kernel copyout() & COW',
    subtitle: 'Supervisor Mode Bypass · filetest Pipe Trap · Re-walkaddr()',
    examWeightLabel: '~15 pts',
    estMinutes: 12,
    simulatorId: 'copyout-exploit',
    briefing: [
      {
        label: 'THE EXPLOIT',
        text: 'When a child calls read(pipe, buf, n), the kernel writes into user buffer buf via copyout() in Supervisor mode using the kernel identity map — user-mode store page faults NEVER fire!',
      },
      {
        label: 'THE PATCH',
        text: 'In copyout(), check pte (V & U). If (*pte & PTE_W) == 0, call cowfault(pagetable, va0); if that fails, return -1.',
      },
      {
        label: 'THE SECOND TRAP',
        text: 'You MUST re-fetch pa0 = walkaddr(pagetable, va0) AFTER cowfault() — otherwise memmove() writes into the OLD physical page (or misses a superpage demotion)!',
      },
    ],
    challenges: [
      {
        id: 's3-q3-copyout-why',
        sectorId: 'sec-3-copyout-backdoor',
        kind: 'one-sentence',
        points: 10,
        tag: 'Q3 · 10 PTS · KERNEL WRITE INVARIANT',
        title: 'Why must copyout() handle COW even though usertrap() handles store faults?',
        prompt: 'Limit to ONE sentence. Even with usertrap() handling scause == 15 store page faults, why must copyout() also invoke the COW fault handler?',
        maxSentences: 1,
        requiredGroups: [
          { label: 'Kernel/supervisor writes bypass user store page fault', keywords: ['kernel', 'supervisor', 'physical', 'bypass', 'not trigger', 'no page fault', 'does not fault', 'without faulting', 'direct'] },
          { label: 'Would overwrite/corrupt shared COW page', keywords: ['overwrite', 'corrupt', 'shared', 'parent', 'modify', 'other process'] },
        ],
        minGroups: 2,
        modelAnswer: 'Kernel writes inside copyout() access physical memory directly in supervisor mode without triggering user-mode store page faults, so they would overwrite a shared COW page and corrupt other processes.',
        rubricNote: 'The filetest invariant requires linking supervisor/direct physical writes to the absence of a user fault and the resulting overwrite of a shared page.',
        whyItMatters: 'COW isolation must cover kernel writes to user buffers as well as user-mode stores.',
      },
      {
        id: 's3-q2-copyout-blanks',
        sectorId: 'sec-3-copyout-backdoor',
        kind: 'code-blanks',
        points: 20,
        tag: 'Q2 · 20 PTS · PROMPT-RENAMED SYMBOLS',
        title: 'Patch copyout() Using Prompt-Defined Helper Names',
        prompt: 'Inside copyout(), the prompt defines resolve_cow(pagetable, va) which returns 0 on success and -1 on error. Fill blanks (1), (2), and (3).',
        examTrapWarning: 'USE resolve_cow (NOT cowfault)! And watch the order of walkaddr()!',
        promptSymbols: [
          { name: 'resolve_cow(pagetable, va)', meaning: 'Resolves COW page at va (replaces cowfault); returns 0 on success' },
          { name: 'walkaddr(pagetable, va)', meaning: 'Returns physical page base address for va (or 0)' },
        ],
        codeTemplate: `va0 = PGROUNDDOWN(dstva);
if(va0 >= MAXVA) return -1;
pte = walk(pagetable, va0, 0);
if(pte == 0 || (*pte & PTE_V) == 0 || (*pte & PTE_U) == 0)
  return -1;
if({{b1}}){
  if({{b2}} != 0)
    return -1;
}
pa0 = {{b3}};
memmove((void*)(pa0 + (dstva - va0)), src, n);`,
        blanks: [
          {
            id: 'b1',
            label: '(1)',
            points: 5,
            accepted: ['(*pte & PTE_W) == 0', '!(*pte & PTE_W)', '(*pte & PTE_W) == 0 && (*pte & PTE_COW)', '*pte & PTE_COW'],
            displayAnswer: '(*pte & PTE_W) == 0',
            quickChips: ['(*pte & PTE_W) == 0', '(*pte & PTE_R) == 0', '(*pte & PTE_V) == 0', '(*pte & PTE_U) == 0'],
          },
          {
            id: 'b2',
            label: '(2)',
            points: 10,
            accepted: ['resolve_cow(pagetable, va0)', 'resolve_cow(pagetable, dstva)'],
            displayAnswer: 'resolve_cow(pagetable, va0)',
            forbiddenSymbols: [
              { symbol: 'cowfault', reason: 'Prompt named the helper resolve_cow(), NOT cowfault()!' },
            ],
            quickChips: ['resolve_cow(pagetable, va0)', 'cowfault(pagetable, va0)', 'kalloc()', 'uvmcopy(pagetable, va0)'],
          },
          {
            id: 'b3',
            label: '(3)',
            points: 5,
            accepted: ['walkaddr(pagetable, va0)', 'PTE2PA(*pte)'],
            displayAnswer: 'walkaddr(pagetable, va0)',
            quickChips: ['walkaddr(pagetable, va0)', 'PA2PTE(va0)', 'walk(pagetable, va0, 0)', 'va0'],
          },
        ],
        whyItMatters: 'Why is walkaddr(pagetable, va0) even safer than PTE2PA(*pte)? Because if va0 is inside a 2 MB superpage, walkaddr() adds the 4 KB sub-page offset (and handles superpage demotion)!',
      },
      {
        id: 's3-q1-copyin',
        sectorId: 'sec-3-copyout-backdoor',
        kind: 'select-one',
        points: 10,
        tag: 'Q1 · 10 PTS · BOUNDARY CHECK',
        title: 'Does copyin() also need to trigger COW allocation?',
        prompt: 'The kernel uses copyin() to copy data FROM user space INTO kernel memory (e.g., write() syscall). Does copyin() need to call cowfault()?',
        options: [
          { id: 'yes', label: 'Yes — any kernel access to a COW page must copy it first' },
          { id: 'no', label: 'No — copyin() only READS user memory, so sharing the COW physical page is safe' },
        ],
        correctId: 'no',
        whyItMatters: 'COW only copies on WRITE! copyin() reads user pages without mutating them, so shared frames stay shared (though walkaddr() still needs superpage offset support for copyin()!).',
      },
    ],
  },

  {
    id: 'sec-4-sv39-superpage',
    number: '04',
    title: 'Sv39 3-Level Tree & 2 MB Superpages',
    subtitle: 'L2→L1 Leaf · PTE_LEAF · walkaddr() Offset · sbrk() Alignment',
    examWeightLabel: '~20 pts',
    estMinutes: 20,
    simulatorId: 'sv39-superpage',
    briefing: [
      {
        label: 'HOW RISC-V ENCODES A 2 MB SUPERPAGE',
        text: 'No x86 PS bit! In Sv39 (L16 slide 48), a level-1 PTE with R=W=X=0 is a branch pointer to an L0 table; a level-1 PTE with ANY of R|W|X set (PTE_LEAF) is a 2 MB leaf superpage (512 × 4 KB)!',
      },
      {
        label: 'THE TWO FUNCTIONS THAT MUST CHANGE',
        text: 'walk() MUST stop early at level 1 when PTE_LEAF(*pte) is true (making pgpte() return the same PTE for all 512 pages!). walkaddr() MUST add the sub-page offset (PGROUNDDOWN(va) - SUPERPGROUNDDOWN(va))!',
      },
      {
        label: 'sbrk() ALIGNMENT RULE',
        text: 'uvmalloc() maps a superpage ONLY when (a % 2MB) == 0 AND a + 2MB <= newsz AND superalloc() != 0. Loop MUST advance a += SUPERPGSIZE - PGSIZE (not +SUPERPGSIZE!) because the for-loop adds PGSIZE.',
      },
    ],
    challenges: [
      {
        id: 's4-q1-level',
        sectorId: 'sec-4-sv39-superpage',
        kind: 'select-one',
        points: 10,
        tag: 'Q1 · 10 PTS · RISC-V Sv39',
        title: 'Where does a 2 MB superpage leaf live & how does hardware recognize it?',
        prompt: 'In RISC-V Sv39 (3 levels: L2, L1, L0), how is a 2 MB superpage represented?',
        options: [
          { id: 'l2', label: 'Level-2 PTE with PTE_V=1 and R=W=X=0', detail: 'Actually a branch to L1 (a leaf at L2 would be 1 GB!)' },
          { id: 'l1-leaf', label: 'Level-1 PTE with PTE_V=1 and at least one of R, W, or X set (PTE_LEAF)', detail: 'Skips L0 completely; 21-bit offset = 2 MB' },
          { id: 'l1-ps', label: 'Level-1 PTE with hardware PS (Page Size) bit 7 set', detail: 'That is x86_64, NOT RISC-V!' },
          { id: 'l0-512', label: '512 contiguous Level-0 PTEs with PTE_COW set', detail: 'That is 512 normal 4 KB pages' },
        ],
        correctId: 'l1-leaf',
        whyItMatters: 'x86_64 uses a PS bit. RISC-V uses the same PTE format at every level and distinguishes leaf from branch by (R|W|X) != 0.',
      },
      {
        id: 's4-q4-walkaddr-hex',
        sectorId: 'sec-4-sv39-superpage',
        kind: 'hex-trace',
        points: 20,
        tag: 'Q4 · 20 PTS · HEX OFFSET TRACE + 1-LINE FIX',
        title: 'Trace the Broken Superpage walkaddr() & Fix It',
        prompt: 'VA range [0x00400000, 0x00600000) is mapped by a single 2 MB superpage at physical base 0x87400000 (L1 leaf PTE has PPN = 0x87400, V|R|W|U). A process calls copyin() on VA = 0x00405020. Trace the BUGGY walkaddr() below and write the missing offset line.',
        examTrapWarning: 'CHECK BIT POSITIONS: 0x00405020 -> PGROUNDDOWN = 0x00405000, SUPERPGROUNDDOWN = 0x00400000!',
        setupBanner: 'Superpage VA base: 0x00400000 -> PA base: 0x87400000 | Target VA: 0x00405020',
        leftTitle: 'walk(pagetable, va, 0) (Correct)',
        leftCode: `for(int level = 2; level > 0; level--) {
  pte_t *pte = &pagetable[PX(level, va)];
  if(*pte & PTE_V) {
    if(level == 1 && PTE_LEAF(*pte))
      return pte; // stops at L1 leaf!
    pagetable = (pagetable_t)PTE2PA(*pte);
  } else return 0;
}
return &pagetable[PX(0, va)];`,
        rightTitle: 'Buggy walkaddr(pagetable, va)',
        rightCode: `pte_t *pte = walk(pagetable, va, 0);
if(pte == 0 || !(*pte & PTE_V) || !(*pte & PTE_U))
  return 0;
uint64 pa = PTE2PA(*pte);
// <-- MISSING SUPERPAGE OFFSET FIX HERE!
return pa;`,
        fields: [
          {
            id: 'f1',
            label: '(a)(i) What hex address does BUGGY walkaddr(pt, 0x00405020) return?',
            points: 5,
            accepted: ['0x87400000', '87400000'],
            displayAnswer: '0x87400000',
            placeholder: '0x...',
          },
          {
            id: 'f2',
            label: '(a)(ii) What hex 4KB-page physical address SHOULD walkaddr(pt, 0x00405020) return?',
            points: 5,
            accepted: ['0x87405000', '87405000'],
            displayAnswer: '0x87405000',
            placeholder: '0x...',
          },
          {
            id: 'f3',
            label: '(b) Write the 1-line C statement (inside `if(issuper(pagetable, va))`) to fix `pa` for ANY VA:',
            points: 10,
            accepted: [
              'pa += PGROUNDDOWN(va) - SUPERPGROUNDDOWN(va)',
              'pa = pa + PGROUNDDOWN(va) - SUPERPGROUNDDOWN(va)',
              'pa += (PGROUNDDOWN(va) & (SUPERPGSIZE - 1))',
              'pa += PGROUNDDOWN(va) & (SUPERPGSIZE - 1)',
              'pa += (PX(0, va) << 12)',
              'pa += PX(0, va) << 12',
              'pa += (PX(0, va) * PGSIZE)',
              'pa += PX(0, va) * PGSIZE',
            ],
            displayAnswer: 'pa += PGROUNDDOWN(va) - SUPERPGROUNDDOWN(va);',
            forbiddenPatterns: [
              { pattern: '0x5000', reason: 'Do not hard-code 0x5000! Write a general expression using va.' },
              { pattern: '0x87405000', reason: 'Do not hard-code the answer! Compute from va.' },
            ],
            placeholder: 'pa += ...;',
          },
        ],
        whyItMatters: 'walkaddr() returns the physical base of the 4 KB page containing va (so copyin/copyout then adds va - PGROUNDDOWN(va) = 0x20 -> 0x87405020!). Without the sub-page offset, every 4 KB page inside a 2 MB superpage aliases onto offset 0!',
      },
      {
        id: 's4-q2-uvmalloc-bug',
        sectorId: 'sec-4-sv39-superpage',
        kind: 'code-blanks',
        points: 20,
        tag: 'Q2 · 20 PTS · OFF-BY-ONE LOOP TRAP',
        title: 'Fill the uvmalloc() Superpage Allocation Guard & Loop Advance',
        prompt: 'In uvmalloc(pagetable, oldsz, newsz, xperm), fill the alignment+size guard, superpage map call, and loop increment. Use the prompt’s macro MEGA_SZ (= 2 MB) and helper alloc_mega().',
        examTrapWarning: 'CLASSIC OFF-BY-ONE TRAP: The for-loop ALREADY runs a += PGSIZE on continue!',
        promptSymbols: [
          { name: 'MEGA_SZ', meaning: '2 MB superpage size (replaces SUPERPGSIZE)' },
          { name: 'alloc_mega()', meaning: 'Allocates one 2 MB physical superpage or returns 0' },
          { name: 'map_mega(pt, va, pa, perm)', meaning: 'Installs L1 leaf PTE; returns 0 on success' },
        ],
        codeTemplate: `for(a = PGROUNDUP(oldsz); a < newsz; a += PGSIZE){
  if({{b1}} && (mem = alloc_mega()) != 0){
    memset(mem, 0, MEGA_SZ);
    if({{b2}} == 0){
      a += {{b3}};
      continue;
    }
    superfree(mem);
  }
  // ... fallback to 4KB kalloc()
}`,
        blanks: [
          {
            id: 'b1',
            label: '(1)',
            points: 10,
            accepted: [
              '(a % MEGA_SZ) == 0 && a + MEGA_SZ <= newsz',
              'a % MEGA_SZ == 0 && a + MEGA_SZ <= newsz',
              'a + MEGA_SZ <= newsz && (a % MEGA_SZ) == 0',
              'a + MEGA_SZ <= newsz && a % MEGA_SZ == 0',
              '(a & (MEGA_SZ - 1)) == 0 && a + MEGA_SZ <= newsz',
            ],
            displayAnswer: '(a % MEGA_SZ) == 0 && a + MEGA_SZ <= newsz',
            forbiddenSymbols: [
              { symbol: 'SUPERPGSIZE', reason: 'Prompt named the macro MEGA_SZ, NOT SUPERPGSIZE!' },
            ],
            quickChips: [
              '(a % MEGA_SZ) == 0 && a + MEGA_SZ <= newsz',
              '(a % SUPERPGSIZE) == 0 && a + SUPERPGSIZE <= newsz',
              'newsz - oldsz >= MEGA_SZ',
              'a + MEGA_SZ < newsz',
            ],
          },
          {
            id: 'b2',
            label: '(2)',
            points: 5,
            accepted: [
              'map_mega(pagetable, a, (uint64)mem, PTE_R|PTE_U|xperm)',
              'map_mega(pagetable, a, (uint64)mem, xperm|PTE_R|PTE_U)',
              'map_mega(pagetable, a, mem, PTE_R|PTE_U|xperm)',
            ],
            displayAnswer: 'map_mega(pagetable, a, (uint64)mem, PTE_R|PTE_U|xperm)',
            forbiddenSymbols: [
              { symbol: 'mapsuper', reason: 'Prompt defined map_mega(), NOT mapsuper()!' },
            ],
            quickChips: [
              'map_mega(pagetable, a, (uint64)mem, PTE_R|PTE_U|xperm)',
              'mapsuper(pagetable, a, (uint64)mem, PTE_R|PTE_U|xperm)',
              'mappages(pagetable, a, MEGA_SZ, (uint64)mem, PTE_R|PTE_U|xperm)',
            ],
          },
          {
            id: 'b3',
            label: '(3)',
            points: 5,
            accepted: ['MEGA_SZ - PGSIZE', '(MEGA_SZ - PGSIZE)'],
            displayAnswer: 'MEGA_SZ - PGSIZE',
            forbiddenSymbols: [
              { symbol: 'SUPERPGSIZE', reason: 'Prompt named the macro MEGA_SZ, NOT SUPERPGSIZE!' },
            ],
            quickChips: ['MEGA_SZ - PGSIZE', 'MEGA_SZ', '512', 'PGSIZE'],
          },
        ],
        whyItMatters: 'Writing `a += MEGA_SZ; continue;` skips 4 KB past the superpage because the for-loop still runs `a += PGSIZE`! And `newsz - oldsz >= 2MB` alone is WRONG if `a` is not 2 MB-aligned!',
      },
    ],
  },

  {
    id: 'sec-5-lifecycle-tlb',
    number: '05',
    title: 'Demotion, Shrink, Pool Lock & TLB',
    subtitle: 'demote() · uvmdealloc() · Empty L0 · superfree() · sfence.vma',
    examWeightLabel: '~15 pts',
    estMinutes: 16,
    simulatorId: 'superpage-lifecycle',
    briefing: [
      {
        label: 'TWO TRIGGERS FOR demote()',
        text: 'Replacing 1 L1 leaf with 512 4 KB pages in a fresh L0 table happens when: (1) sbrk(-n) shrinks into the middle of a superpage; (2) a COW superpage write faults when all 8 superpages are busy.',
      },
      {
        label: 'THE EMPTY-L0 & LOCK TRICKS',
        text: 'mapsuper() checks if an L1 slot points to an all-invalid leftover L0 table and kfree()s it. superfree() keeps ref[i]==1 while running memset(2MB) OUTSIDE supermem.lock so superalloc() cannot steal slot i mid-wipe!',
      },
      {
        label: 'TLB & sfence.vma',
        text: 'xv6 trampoline.S runs sfence.vma zero,zero around csrw satp on every uservec/userret (safe for single-threaded xv6). On multi-threaded SMP, you MUST issue TLB shootdown IPIs + sfence.vma after clearing PTE_W or demoting!',
      },
    ],
    challenges: [
      {
        id: 's5-q3-partial-shrink',
        sectorId: 'sec-5-lifecycle-tlb',
        kind: 'one-sentence',
        points: 10,
        tag: 'Q3 · 10 PTS · 1-SENTENCE EXPLANATION',
        title: 'Why must uvmdealloc() demote a superpage on a partial sbrk(-n) shrink?',
        prompt: 'Limit to ONE sentence. Suppose a process maps a 2 MB superpage at [0x200000, 0x400000) and calls sbrk(-4096). Why can’t uvmunmap() simply unmap the top 4 KB page directly?',
        maxSentences: 1,
        requiredGroups: [
          { label: 'Single L1 PTE maps entire 2MB / no L0 table exists', keywords: ['single', 'one pte', 'entire 2', 'whole 2', 'level-1', 'level 1', 'l1', 'no l0', 'no level-0', 'granularity'] },
          { label: 'Must split/demote into 512 4KB pages first', keywords: ['demot', 'split', '512', '4 kb', '4kb', 'level-0', 'l0'] },
        ],
        minGroups: 2,
        modelAnswer: 'A single level-1 PTE maps the entire 2 MB superpage with no level-0 entries, so it must first be demoted into 512 individual 4 KB PTEs before unmapping only the top 4 KB.',
        rubricNote: 'Key causal link: 1 L1 PTE covers all 2 MB -> cannot drop 4 KB selectively -> must demote/split to 512 4 KB PTEs first.',
        whyItMatters: 'Superpage demotion lets uvmdealloc() reclaim part of a 2 MB mapping while preserving the remaining 4 KB pages.',
      },
      {
        id: 's5-q3-superfree-race',
        sectorId: 'sec-5-lifecycle-tlb',
        kind: 'one-sentence',
        points: 10,
        tag: 'Q3 · 10 PTS · CONCURRENCY TRAP',
        title: 'Why does superfree() set ref[i] = 0 AFTER memset(pa, 1, 2MB), not before?',
        prompt: 'Limit to ONE sentence. In superfree(), when ref[i] == 1, we release supermem.lock before running memset(pa, 1, SUPERPGSIZE) and only set ref[i] = 0 afterwards. What bug occurs if we set ref[i] = 0 before releasing the lock?',
        maxSentences: 1,
        requiredGroups: [
          { label: 'Another CPU / superalloc() allocates the same slot', keywords: ['another cpu', 'concurrent', 'superalloc', 'allocate', 'reuse', 'steal', 'same slot', 'same superpage'] },
          { label: 'memset overwrites/corrupts its data', keywords: ['memset', 'overwrite', 'corrupt', 'wipe', 'junk', 'race', 'zero'] },
        ],
        minGroups: 2,
        modelAnswer: 'Another CPU calling superalloc() could immediately claim slot i while the first CPU’s unlocked memset(pa, 1, SUPERPGSIZE) overwrites the newly allocated superpage with junk.',
        rubricNote: 'Classic kernel lock-release race: keeping ref[i] == 1 acts as an ownership guard while the expensive 2 MB memset runs outside the spinlock.',
        whyItMatters: 'Combines spinlock safety with 2 MB physical memory reclamation.',
      },
      {
        id: 's5-q1-tlb-multithread',
        sectorId: 'sec-5-lifecycle-tlb',
        kind: 'select-one',
        points: 10,
        tag: 'Q1 · 10 PTS · TLB INVARIANT',
        title: 'Why does single-threaded xv6 avoid stale writable TLB entries after uvmcopy() clears PTE_W?',
        prompt: 'In our xv6 implementation, uvmcopy() clears PTE_W on the parent’s PTE without calling sfence_vma() inside uvmcopy(). Why does the parent still fault on its next write in user mode?',
        options: [
          { id: 'hw', label: 'RISC-V hardware automatically snoops memory stores to PTEs and invalidates TLBs' },
          { id: 'userret', label: 'trampoline.S executes sfence.vma zero, zero around csrw satp on every userret() return to user mode' },
          { id: 'kalloc', label: 'krefinc() flushes the TLB on every CPU' },
          { id: 'never', label: 'It actually does NOT fault — the parent corrupts memory on the first write' },
        ],
        correctId: 'userret',
        whyItMatters: 'RISC-V does NOT auto-invalidate TLBs on PTE stores! Single-threaded xv6 is saved ONLY because trampoline.S runs sfence.vma on every kernel->user return. On multi-threaded SMP, you’d need TLB shootdowns!',
      },
    ],
  },

  {
    id: 'sec-6-cowtest-decoder',
    number: '06',
    title: 'Modified cowtest.c Output Traces',
    subtitle: 'Q5 format (30% of quiz) · Exact printf output + counterfactuals',
    examWeightLabel: '30 pts (Q5)',
    estMinutes: 25,
    simulatorId: 'none',
    briefing: [
      {
        label: 'Q5 WEIGHT (30% OF QUIZ)',
        text: 'Q5 is a modified repo test ("not the original test’s exact output") asking for exact printed values (5 pts each) plus a 1-line counterfactual change (10 pts).',
      },
      {
        label: 'NEVER MEMORIZE UNMODIFIED OUTPUTS',
        text: 'Trace every fork(), write(), pipe read() (copyout!), exit(), and sbrk() alignment boundary from scratch. Track refcounts and free-page deltas step by step.',
      },
      {
        label: 'PART (b) COUNTERFACTUAL FORMULA',
        text: 'Always commit to YES/NO first (worth 5 pts!), then write ONE crisp causal sentence linking the mutated line to the changed behavior (worth 5 pts!).',
      },
    ],
    challenges: COWTEST_DECODER_CHALLENGES,
  },
];

export function getAllSectorChallenges() {
  return OS_A3_SECTORS.flatMap((s) => s.challenges);
}
