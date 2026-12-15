import { TestOutputChallenge } from '../../engine/types';

export const COWTEST_DECODER_CHALLENGES: TestOutputChallenge[] = [
  {
    id: 's6-q5-filetest-mod',
    sectorId: 'sec-6-cowtest-decoder',
    kind: 'test-output',
    points: 30,
    tag: 'Q5 · TRACE 1 · 30 PTS · MODIFIED filetest',
    title: 'Modified filetest: Pipe read() + copyout() + Nested Writes',
    prompt: 'Assume a correct COW implementation and successful syscalls. Predict the EXACT values printed by this modified cowtest snippet, then answer Part (b).',
    codeTitle: 'adapted_filetest.c (modified from user/cowtest.c)',
    code: `char buf[4096];

int main(void) {
  int fds[2];
  buf[0] = 99;
  buf[1] = 10;
  pipe(fds);
  int pid = fork();
  if (pid == 0) {
    char x = 7;
    write(fds[1], &x, 1);
    read(fds[0], buf, 1);     // kernel copyout() into child's buf[0]!
    buf[1] += 5;              // user-mode store fault on child's buf!
    printf("child=%d,%d\\n", buf[0], buf[1]);
    exit(0);
  }
  wait(0);
  printf("parent=%d,%d\\n", buf[0], buf[1]);
  exit(0);
}`,
    outputFields: [
      {
        id: 'child',
        label: 'Line 1: child=____',
        points: 10,
        accepted: ['7,15', 'child=7,15'],
        displayAnswer: '7,15',
        placeholder: 'e.g. 7,15',
      },
      {
        id: 'parent',
        label: 'Line 2: parent=____',
        points: 10,
        accepted: ['99,10', 'parent=99,10'],
        displayAnswer: '99,10',
        placeholder: 'e.g. 99,10',
      },
    ],
    counterfactual: {
      prompt: 'Part (b) (10 pts): Run the same test on a kernel where usertrap() handles COW properly, EXCEPT copyout() was NOT modified for COW. Does the parent still print parent=99,10? Answer Yes/No and explain in ONE sentence.',
      yesNoAnswer: 'no',
      points: 10,
      requiredGroups: [
        { label: 'copyout() overwrites shared buf[0] without COW copy', keywords: ['copyout', 'read', 'overwrite', 'shared', 'without faulting', 'no cow', '7'] },
        { label: 'Parent sees buf[0]=7 (corrupted) while buf[1]=10', keywords: ['parent', 'corrupt', 'buf[0]', '7', 'change', 'modif'] },
      ],
      minGroups: 2,
      modelAnswer: 'No; the child’s read() invokes unmodified copyout(), which writes 7 directly to the shared physical page without copying, so the parent sees buf[0] == 7 instead of 99.',
    },
    whyItMatters: 'Notice the sneaky subtlety in Part (b): read() runs BEFORE buf[1] += 5! So copyout() corrupts the shared page FIRST (setting buf[0]=7 for both), and ONLY THEN does buf[1] += 5 trigger usertrap COW (so parent sees 7,10)!',
  },
  {
    id: 's6-q5-three-refcount',
    sectorId: 'sec-6-cowtest-decoder',
    kind: 'test-output',
    points: 30,
    tag: 'Q5 · TRACE 2 · 30 PTS · MODIFIED threetest + FREEPAGES',
    title: '3-Process COW Chain: Exact Free-Page Accounting',
    prompt: 'Assume a helper freepages() returns the current count of free 4 KB pages. Before fork(), parent maps a 1-page array `p` (initialized to 1) and `f0 = freepages()`. Ignore stack/page-table overhead — track ONLY the data page `p` (Δp = change in free 4 KB frames backing `p`).',
    codeTitle: 'adapted_three_accounting.c',
    code: `// Track ONLY the physical frames backing data page 'p'
// Initially: P0 owns 1 frame F0 for 'p' (ref[F0] = 1).
int *p = (int*)sbrk(4096);
*p = 10;

int pid1 = fork();           // Point A: P0 + P1 share F0
if (pid1 == 0) {
  int pid2 = fork();         // Point B: P0 + P1 + P2 share F0
  if (pid2 == 0) {
    *p = 30;                 // P2 writes -> allocates F1!
    exit(0);                 // P2 exits -> frees F1!
  }
  wait(0);
  *p = 20;                   // P1 writes -> allocates F2!
  exit(0);                   // P1 exits -> frees F2!
}
wait(0);
*p = 40;                     // Point C: P0 writes!`,
    outputFields: [
      {
        id: 'refB',
        label: 'ref[F0] immediately at Point B (after both forks, before any write)',
        points: 5,
        accepted: ['3'],
        displayAnswer: '3',
        placeholder: 'integer',
      },
      {
        id: 'afterP2write',
        label: 'ref[F0] immediately after P2 executes *p = 30 (before P2 exits)',
        points: 5,
        accepted: ['2'],
        displayAnswer: '2',
        placeholder: 'integer',
      },
      {
        id: 'totalKallocs',
        label: 'Total NEW data frames kalloc()ed for `p` across P2, P1, and P0 writes combined (with ref==1 shortcut)',
        points: 10,
        accepted: ['2'],
        displayAnswer: '2',
        placeholder: 'integer (0, 1, 2, or 3)',
      },
    ],
    counterfactual: {
      prompt: 'Part (b) (10 pts): At Point C (*p = 40 in P0), does cowfault() need to call kalloc() if krefcnt(F0) == 1 optimization is implemented? Answer Yes/No and explain in ONE sentence.',
      yesNoAnswer: 'no',
      points: 10,
      requiredGroups: [
        { label: 'ref[F0] is already 1 (P1 and P2 detached/exited)', keywords: ['ref', '1', 'only', 'sole', 'last'] },
        { label: 'Just restores PTE_W / clears PTE_COW in place', keywords: ['pte_w', 'writable', 'in place', 'in-place', 'clear', 'no copy', 'reclaim'] },
      ],
      minGroups: 2,
      modelAnswer: 'No; after P2 and P1 split off and exited, ref[F0] is 1, so cowfault() simply restores PTE_W and clears PTE_COW in place without allocating or copying.',
    },
    whyItMatters: 'Count carefully: P2 write (ref 3->2, +1 kalloc F1), P1 write (ref 2->1, +1 kalloc F2), P0 write (ref==1, +0 kalloc!). Total = 2 allocations, NOT 3!',
  },
  {
    id: 's6-q5-superpg-align',
    sectorId: 'sec-6-cowtest-decoder',
    kind: 'test-output',
    points: 30,
    tag: 'Q5 · TRACE 3 · 30 PTS · MODIFIED superpg_test',
    title: 'Modified superpg_test: Alignment Boundary + pgpte() Equality',
    prompt: 'Assume `sbrk(0)` starts at `0x4000` (16 KB, NOT 2 MB-aligned), `PGSIZE = 0x1000`, `SUPERPGSIZE = 0x200000` (2 MB), and `pgpte(va)` returns `*walk(pt, va, 0)`. Predict exact printed values.',
    codeTitle: 'adapted_superpg.c (modified from user/cowtest.c)',
    code: `char *end = sbrk(4 * 1024 * 1024); // oldsz=0x4000 -> newsz=0x404000
// Region [0x4000..0x200000): 4KB pages
// Region [0x200000..0x400000): 1 x 2MB superpage!
// Region [0x400000..0x404000): 4KB pages

uint64 p0 = pgpte((void*)0x004000);
uint64 p1 = pgpte((void*)0x005000);
uint64 s0 = pgpte((void*)0x200000);
uint64 s1 = pgpte((void*)0x201000);
uint64 s2 = pgpte((void*)0x3FF000);
uint64 t0 = pgpte((void*)0x400000);

printf("small_eq=%d\\n", p0 == p1);
printf("super_eq=%d\\n", (s0 == s1) && (s1 == s2));
printf("cross_eq=%d\\n", s2 == t0);
printf("leaf_bit=%d\\n", (s0 & (PTE_R|PTE_W|PTE_X)) != 0);`,
    outputFields: [
      {
        id: 'small_eq',
        label: 'small_eq=____ (0 or 1)',
        points: 5,
        accepted: ['0'],
        displayAnswer: '0',
        placeholder: '0 or 1',
      },
      {
        id: 'super_eq',
        label: 'super_eq=____ (0 or 1)',
        points: 5,
        accepted: ['1'],
        displayAnswer: '1',
        placeholder: '0 or 1',
      },
      {
        id: 'cross_eq',
        label: 'cross_eq=____ (0 or 1)',
        points: 5,
        accepted: ['0'],
        displayAnswer: '0',
        placeholder: '0 or 1',
      },
      {
        id: 'leaf_bit',
        label: 'leaf_bit=____ (0 or 1)',
        points: 5,
        accepted: ['1'],
        displayAnswer: '1',
        placeholder: '0 or 1',
      },
    ],
    counterfactual: {
      prompt: 'Part (b) (10 pts): Change `sbrk(4 * 1024 * 1024)` to `sbrk(2 * 1024 * 1024)` (still starting from `oldsz = 0x4000`). Now what does `super_eq` print (0 or 1), and why? Explain in ONE sentence.',
      yesNoAnswer: undefined,
      points: 10,
      requiredGroups: [
        { label: 'Prints 0 / no superpage allocated', keywords: ['0', 'no superpage', 'not allocated', '4kb', '4 kb'] },
        { label: '0x200000 + 2MB exceeds newsz (0x204000) / unaligned', keywords: ['0x204000', '0x400000', 'exceed', 'fit', 'align', 'boundary', 'newsz'] },
      ],
      minGroups: 2,
      modelAnswer: 'It prints 0 because starting from unaligned 0x4000, newsz is 0x204000, so no full 2 MB-aligned region [0x200000, 0x400000) fits inside [oldsz, newsz).',
    },
    whyItMatters: 'Calling sbrk(2MB) does NOT guarantee a superpage unless a full 2 MB-aligned block fits inside [PGROUNDUP(oldsz), newsz).',
  },
  {
    id: 's6-q5-super-fork-cow',
    sectorId: 'sec-6-cowtest-decoder',
    kind: 'test-output',
    points: 30,
    tag: 'Q5 · TRACE 4 · 30 PTS · SUPERPAGE + FORK + WRITE',
    title: 'Superpage Fork & COW Write: Tracking pgpte() Before vs After Write',
    prompt: 'Assume the COW-superpage design (fork shares superpages with PTE_COW; write allocates a new superpage if free). `s` is 2 MB-aligned and mapped by superpage S0 (`*(int*)s = 11`). All other 7 superpages are free.',
    codeTitle: 'adapted_super_cow_fork.c',
    code: `uint64 p_before = pgpte(s);
int pid = fork();
if (pid == 0) {
  uint64 c_before = pgpte(s);
  int same_pa_before = (PTE2PA(c_before) == PTE2PA(p_before));
  int c_w_before     = (c_before & PTE_W) != 0;
  *(int*)s = 22;                // Child writes to COW superpage!
  uint64 c_after = pgpte(s);
  int same_pa_after  = (PTE2PA(c_after) == PTE2PA(p_before));
  int c_w_after      = (c_after & PTE_W) != 0;
  printf("%d %d %d %d\\n",
         same_pa_before, c_w_before, same_pa_after, c_w_after);
  exit(0);
}
wait(0);
printf("parent_val=%d\\n", *(int*)s);`,
    outputFields: [
      {
        id: 'flags',
        label: 'Line 1: four bits (same_pa_before c_w_before same_pa_after c_w_after)',
        points: 10,
        accepted: ['1 0 0 1', '1,0,0,1'],
        displayAnswer: '1 0 0 1',
        placeholder: 'e.g. 1 0 0 1',
      },
      {
        id: 'pval',
        label: 'Line 2: parent_val=____',
        points: 10,
        accepted: ['11', 'parent_val=11'],
        displayAnswer: '11',
        placeholder: 'integer',
      },
    ],
    counterfactual: {
      prompt: 'Part (b) (10 pts): Suppose all 8 superpages are ALREADY in use when the child runs `*(int*)s = 22`. With demote() fallback, does the child get killed? Answer Yes/No and explain in ONE sentence.',
      yesNoAnswer: 'no',
      points: 10,
      requiredGroups: [
        { label: 'demote() replaces superpage with 512 4KB pages', keywords: ['demot', '512', '4 kb', '4kb', 'ordinary', 'split'] },
        { label: 'Copies 2MB contents and lets write succeed', keywords: ['copy', 'copies', 'succeed', 'writable', 'continues'] },
      ],
      minGroups: 2,
      modelAnswer: 'No; when superalloc() returns 0, cowfault() calls demote() to copy the 2 MB superpage into 512 ordinary 4 KB pages and releases one superpage reference so the write succeeds.',
    },
    whyItMatters: 'Notice the exact 4-bit transition `1 0 0 1`: before write, child shares parent PA (`1`) with `PTE_W == 0` (`0`); after write, child has a new PA (`0`) with `PTE_W == 1` (`1`)!',
  },
  {
    id: 's6-q5-ro-and-shrink',
    sectorId: 'sec-6-cowtest-decoder',
    kind: 'test-output',
    points: 30,
    tag: 'Q5 · TRACE 5 · 30 PTS · FAULT TERMINATION + PARTIAL SHRINK',
    title: 'Illegal Read-Only Write vs Legal Partial Superpage Shrink',
    prompt: 'Assume a correct COW and superpage implementation. Child A attempts to overwrite address 0x0 (its own read-only text segment). Child B allocates a superpage at [0x200000, 0x400000) and calls `sbrk(-4096)`. Predict exact outputs.',
    codeTitle: 'adapted_kill_and_shrink.c',
    code: `int stA = 0, stB = 0;
if (fork() == 0) {
  *(volatile char*)0x0 = 1;  // write to TEXT (R-X, W=0, COW=0)
  printf("A_ALIVE\\n");
  exit(0);
}
wait(&stA);

// Assume current sbrk(0) == 0x200000
sbrk(2 * 1024 * 1024);       // maps 1 superpage [0x200000, 0x400000)
if (fork() == 0) {
  sbrk(-4096);               // shrinks to 0x3FF000 (triggers demote!)
  uint64 a = pgpte((void*)0x200000);
  uint64 b = pgpte((void*)0x201000);
  printf("B_EQ=%d\\n", a == b);
  exit(0);
}
wait(&stB);
printf("stA=%d stB=%d\\n", stA, stB);`,
    outputFields: [
      {
        id: 'b_eq',
        label: 'B_EQ=____ (0 or 1 — after sbrk(-4096) demoted the superpage!)',
        points: 10,
        accepted: ['0'],
        displayAnswer: '0',
        placeholder: '0 or 1',
      },
      {
        id: 'statuses',
        label: 'Final line: stA=____ stB=____ (note: killed process exits with -1)',
        points: 10,
        accepted: ['-1 0', 'stA=-1 stB=0', '-1, 0'],
        displayAnswer: '-1 0',
        placeholder: 'e.g. -1 0',
      },
    ],
    counterfactual: {
      prompt: 'Part (b) (10 pts): In Child B, what if `sbrk(-4096)` was called when the kernel did NOT implement demote() in `uvmdealloc()`? Does Child B print `B_EQ=0`? Answer Yes/No and explain in ONE sentence.',
      yesNoAnswer: 'no',
      points: 10,
      requiredGroups: [
        { label: 'Kernel panics / uvmunmap rejects partial superpage', keywords: ['panic', 'uvmunmap', 'part of a superpage', 'crash', 'cannot unmap'] },
        { label: 'Cannot unmap 4 KB from an intact 2 MB L1 leaf', keywords: ['partial', 'superpage', '2 mb', '2mb', '4 kb', '4kb', 'middle', 'single'] },
      ],
      minGroups: 2,
      modelAnswer: 'No; without demote(), uvmunmap() cannot unmap a single 4 KB slice from an intact 2 MB level-1 superpage and triggers a kernel panic ("part of a superpage").',
    },
    whyItMatters: 'Look at `B_EQ=0`: BEFORE `sbrk(-4096)`, `pgpte(0x200000) == pgpte(0x201000)` was `1` (same L1 leaf). AFTER `demote()`, they point to two DISTINCT L0 PTEs (`0x200000` vs `0x201000`), so `a == b` flips to `0`!',
  },
];
