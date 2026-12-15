import { BossExam } from '../../engine/types';

export const OS_A3_BOSSES: BossExam[] = [
  {
    id: 'boss-1-cow',
    code: 'QUIZ 1',
    title: 'Copy-on-Write & copyout() Focus',
    subtitle: '15-min / 100-pt closed-book mock quiz covering COW fork, refcounts, store page faults, copyout(), and modified cowtest output.',
    difficulty: 'STANDARD · 100 PTS',
    timeLimitSec: 900,
    focusTags: ['Q1: 10 pts', 'Q2: 20 pts', 'Q3: 20 pts', 'Q4: 20 pts', 'Q5: 30 pts'],
    challenges: [
      {
        id: 'b1-q1',
        sectorId: 'boss-1-cow',
        kind: 'select-one',
        points: 10,
        tag: 'Q1 · 10 PTS · SELECT ONE',
        title: 'Store Page Fault Handling Privilege Mode',
        prompt: 'When a user process writes to a shared copy-on-write page, the page copy and PTE update in cowfault() execute in ( user mode / supervisor [kernel] mode ), triggered by RISC-V scause ( 13 / 15 ).',
        options: [
          { id: 'u13', label: 'User mode, scause = 13' },
          { id: 'u15', label: 'User mode, scause = 15' },
          { id: 's13', label: 'Supervisor (kernel) mode, scause = 13' },
          { id: 's15', label: 'Supervisor (kernel) mode, scause = 15' },
        ],
        correctId: 's15',
        whyItMatters: 'Store/AMO page fault is scause 15; trap enters usertrap() in supervisor mode so the kernel can call kalloc() and edit page tables.',
      },
      {
        id: 'b1-q2',
        sectorId: 'boss-1-cow',
        kind: 'code-blanks',
        points: 20,
        tag: 'Q2 · 20 PTS (5, 10, 5) · PROMPT-RENAMED SYMBOLS',
        title: 'COW Page Fault Handler in usertrap() / cow_resolve()',
        prompt: 'Use ONLY the prompt-defined identifiers below. Fill the 3 blanks in order. (5, 10, and 5 points.)',
        examTrapWarning: 'USE PTE_C, get_ref(), and drop_ref() — NOT PTE_COW, krefcnt, or kfree!',
        promptSymbols: [
          { name: 'PTE_C', meaning: 'RSW bit 8 marking a COW page' },
          { name: 'get_ref(pa)', meaning: 'Returns current physical page reference count' },
          { name: 'drop_ref(pa)', meaning: 'Decrements refcount and frees page if it hits 0' },
        ],
        codeTemplate: `int cow_resolve(pagetable_t pt, uint64 va) {
  if(va >= MAXVA) return -1;
  pte_t *pte = walk(pt, va, 0);
  if(pte == 0 || !(*pte & PTE_V) || !(*pte & PTE_U) || {{b1}})
    return -1;
  uint64 pa = PTE2PA(*pte);
  uint flags = {{b2}};
  if(get_ref(pa) == 1) {
    *pte = PA2PTE(pa) | flags;
    return 0;
  }
  char *mem = kalloc();
  if(mem == 0) return -1;
  memmove(mem, (char*)pa, PGSIZE);
  *pte = PA2PTE(mem) | flags;
  {{b3}};
  return 0;
}`,
        blanks: [
          {
            id: 'b1',
            label: '(1)',
            points: 5,
            accepted: ['!(*pte & PTE_C)', '(*pte & PTE_C) == 0'],
            displayAnswer: '!(*pte & PTE_C)',
            forbiddenSymbols: [{ symbol: 'PTE_COW', reason: 'Prompt named the bit PTE_C, not PTE_COW!' }],
          },
          {
            id: 'b2',
            label: '(2)',
            points: 10,
            accepted: [
              '(PTE_FLAGS(*pte) | PTE_W) & ~PTE_C',
              '(PTE_FLAGS(*pte) & ~PTE_C) | PTE_W',
              'PTE_FLAGS(*pte) | PTE_W & ~PTE_C',
            ],
            displayAnswer: '(PTE_FLAGS(*pte) | PTE_W) & ~PTE_C',
            forbiddenSymbols: [{ symbol: 'PTE_COW', reason: 'Prompt named the bit PTE_C, not PTE_COW!' }],
          },
          {
            id: 'b3',
            label: '(3)',
            points: 5,
            accepted: ['drop_ref(pa)', 'drop_ref((void*)pa)'],
            displayAnswer: 'drop_ref(pa)',
            forbiddenSymbols: [{ symbol: 'kfree', reason: 'Prompt defined drop_ref(pa) for this snippet!' }],
          },
        ],
        whyItMatters: 'Watch all three pieces: reject non-PTE_C, set PTE_W while clearing PTE_C, and decrement old PA ref ONLY AFTER installing the new PTE!',
      },
      {
        id: 'b1-q3',
        sectorId: 'boss-1-cow',
        kind: 'one-sentence',
        points: 20,
        tag: 'Q3 · 20 PTS · ONE-SENTENCE INVARIANT',
        title: 'Why copyout() + Boot freerange() Refcount Initialization Matter',
        prompt: 'Limit to ONE sentence. Why does xv6 still fail cowtest’s `file` test if usertrap() handles COW store faults correctly, but copyout() is left unmodified?',
        maxSentences: 1,
        requiredGroups: [
          { label: 'copyout() writes directly in kernel/supervisor mode without faulting', keywords: ['kernel', 'supervisor', 'physical', 'bypass', 'not fault', 'no page fault', 'no store fault', 'without faulting', 'direct'] },
          { label: 'Overwrites shared COW page / corrupts parent buffer', keywords: ['overwrite', 'corrupt', 'shared', 'parent', 'buf'] },
        ],
        minGroups: 2,
        modelAnswer: 'Because read() invokes copyout(), which writes directly to physical memory in supervisor mode without triggering user-mode store page faults, overwriting the parent’s shared buffer.',
        rubricNote: 'Exact causal chain: read() -> copyout() -> supervisor physical write -> no fault -> overwrites shared frame.',
        whyItMatters: 'Core COW invariant tested explicitly by `cowtest file`.',
      },
      {
        id: 'b1-q4',
        sectorId: 'boss-1-cow',
        kind: 'hex-trace',
        points: 20,
        tag: 'Q4 · 20 PTS (5, 5, 10) · TWO-SNIPPET TRACE + 1-LINE FIX',
        title: 'Following pa0 Across copyout() and cowfault()',
        prompt: 'Parent and Child share VA 0x5000 mapped to PA 0x80301000 (W=0, COW=1, ref=2). Child calls read() into dstva = 0x5040. cowfault() allocates NEW PA 0x80308000 and updates the child’s PTE. Trace the BUGGY copyout() on the left, then write the 1-line fix.',
        setupBanner: 'dstva = 0x5040 (va0 = 0x5000) | Old PA = 0x80301000 | New PA from kalloc() = 0x80308000',
        leftTitle: 'Buggy copyout()',
        leftCode: `va0 = PGROUNDDOWN(dstva);
pa0 = walkaddr(pagetable, va0); // Line 1
pte = walk(pagetable, va0, 0);
if((*pte & PTE_W) == 0 && cowfault(pagetable, va0) != 0)
  return -1;
// <-- Missing line here!
memmove((void*)(pa0 + (dstva - va0)), src, n); // Line 2`,
        rightTitle: 'cowfault() effect',
        rightCode: `// Allocates 0x80308000, copies 4096 bytes,
// sets *pte = PA2PTE(0x80308000) | ... | PTE_W,
// calls kfree(0x80301000) -> ref 2 -> 1.
// Returns 0.`,
        fields: [
          {
            id: 'a1',
            label: '(a)(i) Value of `pa0` immediately after Line 1:',
            points: 5,
            accepted: ['0x80301000', '80301000'],
            displayAnswer: '0x80301000',
            placeholder: '0x...',
          },
          {
            id: 'a2',
            label: '(a)(ii) Destination physical byte address written by BUGGY Line 2 (`pa0 + (dstva - va0)`):',
            points: 5,
            accepted: ['0x80301040', '80301040'],
            displayAnswer: '0x80301040',
            placeholder: '0x...',
          },
          {
            id: 'b',
            label: '(b) Insert ONE C statement before Line 2 so copyout() writes to the new page for ANY dstva:',
            points: 10,
            accepted: ['pa0 = walkaddr(pagetable, va0)', 'pa0 = PTE2PA(*pte)'],
            displayAnswer: 'pa0 = walkaddr(pagetable, va0);',
            forbiddenPatterns: [
              { pattern: '0x80308000', reason: 'Hard-coded address forbidden! Re-lookup via walkaddr(pagetable, va0).' },
            ],
            placeholder: 'pa0 = ...;',
          },
        ],
        whyItMatters: 'The stale cached variable `pa0` survives across `cowfault()`, writing to `0x80301040` in the parent frame instead of `0x80308040`.',
      },
      {
        id: 'b1-q5',
        sectorId: 'boss-1-cow',
        kind: 'test-output',
        points: 30,
        tag: 'Q5 · 30 PTS (20 + 10) · MODIFIED COWTEST OUTPUT',
        title: 'Predict Modified COW Fork + OOM + Pipe Output',
        prompt: 'Assume a correct COW kernel. `g[0] = 5` in a global writable page. Predict exact printed lines and answer Part (b).',
        codeTitle: 'quiz1_cowtest.c',
        code: `int g[1024];
int main(void) {
  int fds[2], st;
  g[0] = 5; g[1] = 12;
  pipe(fds);
  if (fork() == 0) {
    if (fork() == 0) {
      g[0] = 50;
      write(fds[1], &g[0], sizeof(int));
      exit(0);
    }
    wait(0);
    read(fds[0], &g[1], sizeof(int)); // copyout into child1's g[1]
    printf("c1=%d,%d\\n", g[0], g[1]);
    exit(0);
  }
  wait(&st);
  printf("p=%d,%d st=%d\\n", g[0], g[1], st);
  exit(0);
}`,
        outputFields: [
          {
            id: 'c1',
            label: 'Line 1: c1=____',
            points: 10,
            accepted: ['5,50', 'c1=5,50'],
            displayAnswer: '5,50',
            placeholder: 'e.g. 5,50',
          },
          {
            id: 'p',
            label: 'Line 2: p=____ st=____ (write as: 5,12 0)',
            points: 10,
            accepted: ['5,12 0', 'p=5,12 st=0', '5,12,0'],
            displayAnswer: '5,12 0',
            placeholder: 'e.g. 5,12 0',
          },
        ],
        counterfactual: {
          prompt: 'Part (b) (10 pts): Suppose `uvmcopy()` mistakenly cleared `PTE_W` ONLY on the child’s PTE, leaving `PTE_W == 1` on the parent’s PTE. If the parent executed `g[0] = 99;` BEFORE `wait(&st)` (while child1 hasn’t written yet), would `c1` still print `g[0] == 5`? Answer Yes/No and explain in ONE sentence.',
          yesNoAnswer: 'no',
          points: 10,
          requiredGroups: [
            { label: 'Parent PTE_W is still 1 / does not fault', keywords: ['pte_w', 'writable', 'not fault', 'no fault', 'without faulting'] },
            { label: 'Overwrites shared frame so child1 sees 99', keywords: ['shared', 'overwrite', '99', 'child', 'corrupt'] },
          ],
          minGroups: 2,
          modelAnswer: 'No; because the parent’s PTE kept PTE_W set, its write `g[0] = 99` does not fault and directly overwrites the shared physical page, causing child1 to see 99.',
        },
        whyItMatters: 'Notice child2 wrote `g[0] = 50` (COW copy for child2 only), sent `50` through pipe, and child1 read `50` into `g[1]` via `copyout()` -> `c1=5,50`, while parent stayed `5,12`!',
      },
    ],
  },

  {
    id: 'boss-2-superpage',
    code: 'QUIZ 2',
    title: 'Sv39 2 MB Superpages Focus',
    subtitle: '15-min / 100-pt closed-book mock quiz covering RISC-V L1 leaf PTEs, walk(), walkaddr(), uvmalloc(), demote(), and modified superpg_test.',
    difficulty: 'SUPERPAGES · 100 PTS',
    timeLimitSec: 900,
    focusTags: ['Sv39 L1 Leaf', 'walk/walkaddr', 'demote()', 'sbrk() Align', 'superpg_test'],
    challenges: [
      {
        id: 'b2-q1',
        sectorId: 'boss-2-superpage',
        kind: 'select-one',
        points: 10,
        tag: 'Q1 · 10 PTS · SELECT ONE',
        title: 'How many 4 KB pages does a single RISC-V Sv39 L1 leaf PTE map?',
        prompt: 'A valid level-1 leaf PTE (with PTE_R set) maps how many bytes / 4 KB pages, and how many VA bits form the byte offset inside it?',
        options: [
          { id: 'a', label: '1 MB (256 × 4 KB pages), 20-bit offset' },
          { id: 'b', label: '2 MB (512 × 4 KB pages), 21-bit offset' },
          { id: 'c', label: '4 MB (1024 × 4 KB pages), 22-bit offset' },
          { id: 'd', label: '1 GB (262,144 × 4 KB pages), 30-bit offset' },
        ],
        correctId: 'b',
        whyItMatters: 'Sv39: 9-bit L0 index + 12-bit 4KB offset = 21-bit offset = 2^21 bytes = 2 MB = 512 × 4 KB pages! (L2 leaf would be 30-bit = 1 GB.)',
      },
      {
        id: 'b2-q2',
        sectorId: 'boss-2-superpage',
        kind: 'code-blanks',
        points: 20,
        tag: 'Q2 · 20 PTS (5, 10, 5) · PROMPT-RENAMED SYMBOLS',
        title: 'Superpage-Aware walk() and uvmunmap()',
        prompt: 'Use ONLY the prompt’s macro `IS_LEAF(x)` and `MEGA_BYTES` (= 2 MB) and `free_mega(pa)`. Fill blanks (1), (2), and (3).',
        examTrapWarning: 'USE IS_LEAF, MEGA_BYTES, and free_mega — NOT PTE_LEAF, SUPERPGSIZE, or superfree!',
        promptSymbols: [
          { name: 'IS_LEAF(pte)', meaning: 'Non-zero if any of PTE_R, PTE_W, PTE_X is set' },
          { name: 'MEGA_BYTES', meaning: '2 MB (2 * 1024 * 1024)' },
          { name: 'free_mega(pa)', meaning: 'Decrements superpage refcount and frees if 0' },
        ],
        codeTemplate: `// Part A: Inside walk(pagetable_t pt, uint64 va, int alloc)
for(int level = 2; level > 0; level--) {
  pte_t *pte = &pt[PX(level, va)];
  if(*pte & PTE_V) {
    if({{b1}})
      return pte;
    pt = (pagetable_t)PTE2PA(*pte);
  } else { ... }
}

// Part B: Inside uvmunmap(pt, va, npages, do_free) when issuper(pt, a) is true
if((a % MEGA_BYTES) != 0 || a + MEGA_BYTES > va + npages*PGSIZE)
  panic("uvmunmap: partial");
if(do_free)
  {{b2}};
*pte = 0;
a += {{b3}};`,
        blanks: [
          {
            id: 'b1',
            label: '(1)',
            points: 5,
            accepted: ['level == 1 && IS_LEAF(*pte)', 'IS_LEAF(*pte) && level == 1', 'IS_LEAF(*pte)'],
            displayAnswer: 'level == 1 && IS_LEAF(*pte)',
            forbiddenSymbols: [{ symbol: 'PTE_LEAF', reason: 'Prompt named the macro IS_LEAF(), NOT PTE_LEAF()!' }],
          },
          {
            id: 'b2',
            label: '(2)',
            points: 10,
            accepted: ['free_mega((void*)PTE2PA(*pte))', 'free_mega(PTE2PA(*pte))', 'free_mega((void *)PTE2PA(*pte))'],
            displayAnswer: 'free_mega((void*)PTE2PA(*pte))',
            forbiddenSymbols: [
              { symbol: 'superfree', reason: 'Prompt defined free_mega(), NOT superfree()!' },
              { symbol: 'kfree', reason: 'Superpages come from the reserved 2MB pool — calling kfree() panics!' },
            ],
          },
          {
            id: 'b3',
            label: '(3)',
            points: 5,
            accepted: ['MEGA_BYTES - PGSIZE', '(MEGA_BYTES - PGSIZE)'],
            displayAnswer: 'MEGA_BYTES - PGSIZE',
            forbiddenSymbols: [{ symbol: 'SUPERPGSIZE', reason: 'Prompt named the macro MEGA_BYTES, NOT SUPERPGSIZE!' }],
          },
        ],
        whyItMatters: 'Every single loop over `a += PGSIZE` (uvmalloc, uvmcopy, uvmunmap) MUST advance `a += MEGA_BYTES - PGSIZE` when handling a superpage!',
      },
      {
        id: 'b2-q3',
        sectorId: 'boss-2-superpage',
        kind: 'one-sentence',
        points: 20,
        tag: 'Q3 · 20 PTS · ONE-SENTENCE INVARIANT',
        title: 'Why mapsuper() Checks and Frees an Empty Leftover L0 Page Table',
        prompt: 'Limit to ONE sentence. Suppose a process allocated 4 KB pages in [0x200000, 0x204000), shrank back via sbrk(-16384), and then called sbrk(2*1024*1024). Why does mapsuper() inspect the L1 PTE’s existing L0 table before writing the 2 MB leaf PTE?',
        maxSentences: 1,
        requiredGroups: [
          { label: 'Old/empty L0 page table still valid at L1 slot', keywords: ['l0', 'level-0', 'level 0', 'empty', 'leftover', 'old', 'still'] },
          { label: 'Verify no valid entries and kfree() it to avoid memory leak / remap error', keywords: ['kfree', 'free', 'leak', 'valid', 'reclaim', 'overwrite'] },
        ],
        minGroups: 2,
        modelAnswer: 'Earlier 4 KB unmappings leave an empty level-0 page table referenced by the L1 slot, so mapsuper() must confirm all 512 entries are invalid and kfree() that table to prevent leaking a page-table page before installing the L1 leaf.',
        rubricNote: 'Must mention the leftover L0 page table AND freeing it (or checking for valid mappings) before overwriting the L1 PTE.',
        whyItMatters: 'Shrinking then re-growing across a 2 MB boundary can leave an empty L0 table that must be reclaimed before installing a superpage.',
      },
      {
        id: 'b2-q4',
        sectorId: 'boss-2-superpage',
        kind: 'hex-trace',
        points: 20,
        tag: 'Q4 · 20 PTS (5, 5, 10) · BIT-SLICE & POOL TRACE',
        title: 'Trace Sv39 Indices & Physical Pool Boundaries',
        prompt: 'In xv6 (`KERNBASE = 0x80000000`, `PHYSTOP = 0x88000000`, 128 MB RAM), `NSUPERPG = 8` reserves the top 8 × 2 MB superpages starting at `SUPERBASE`. A superpage is mapped at VA `0x00600000` -> PA `0x87200000`. Answer all three.',
        setupBanner: 'PHYSTOP = 0x88000000 | NSUPERPG = 8 | VA = 0x00603080 inside superpage [0x00600000..0x00800000) -> PA 0x87200000',
        leftTitle: 'Physical Memory Layout',
        leftCode: `KERNBASE  = 0x80000000
PHYSTOP   = 0x88000000  (128 MB)
SUPERBASE = PHYSTOP - NSUPERPG * 0x200000`,
        rightTitle: 'Sv39 Indexing Macros',
        rightCode: `PX(2, va) = (va >> 30) & 0x1FF
PX(1, va) = (va >> 21) & 0x1FF
PX(0, va) = (va >> 12) & 0x1FF`,
        fields: [
          {
            id: 'superbase',
            label: '(a)(i) Exact hex value of `SUPERBASE` when `NSUPERPG = 8`:',
            points: 5,
            accepted: ['0x87000000', '87000000'],
            displayAnswer: '0x87000000',
            placeholder: '0x...',
          },
          {
            id: 'l1idx',
            label: '(a)(ii) Decimal Level-1 index `PX(1, 0x00603080)` (hint: 0x600000 / 0x200000):',
            points: 5,
            accepted: ['3', '0x3'],
            displayAnswer: '3',
            placeholder: 'decimal index',
          },
          {
            id: 'bytepa',
            label: '(b) Exact physical byte address translated from VA `0x00603080` (PA base `0x87200000`):',
            points: 10,
            accepted: ['0x87203080', '87203080'],
            displayAnswer: '0x87203080',
            placeholder: '0x...',
          },
        ],
        whyItMatters: 'Check the mental math: `8 * 2MB = 16MB = 0x1000000`, `0x88000000 - 0x1000000 = 0x87000000`. `0x00600000 / 0x200000 = 3`. 21-bit offset of `0x00603080` is `0x003080`, so PA = `0x87203080`!',
      },
      {
        id: 'b2-q5',
        sectorId: 'boss-2-superpage',
        kind: 'test-output',
        points: 30,
        tag: 'Q5 · 30 PTS (20 + 10) · MODIFIED superpg_test',
        title: 'Modified superpg_test: Alignment + Partial Shrink + pgpte()',
        prompt: 'Assume `oldsz = 0x100000` (1 MB). `sbrk(5 * 1024 * 1024)` grows to `0x600000` (6 MB). Predict exact printed values and answer Part (b).',
        codeTitle: 'quiz2_superpg.c',
        code: `// Initial sbrk(0) == 0x100000 (1 MB)
sbrk(5 * 1024 * 1024); // newsz = 0x600000 (6 MB)
// Superpages created at: [0x200000..0x400000) and [0x400000..0x600000)

int eqA = (pgpte((void*)0x100000) == pgpte((void*)0x101000));
int eqB = (pgpte((void*)0x200000) == pgpte((void*)0x3FF000));
int eqC = (pgpte((void*)0x3FF000) == pgpte((void*)0x400000));

sbrk(-4096);           // shrinks 0x600000 -> 0x5FF000 (demotes 2nd superpage!)
int eqD = (pgpte((void*)0x200000) == pgpte((void*)0x201000));
int eqE = (pgpte((void*)0x400000) == pgpte((void*)0x401000));
printf("%d %d %d %d %d\\n", eqA, eqB, eqC, eqD, eqE);`,
        outputFields: [
          {
            id: 'abc',
            label: 'First three bits: eqA eqB eqC',
            points: 10,
            accepted: ['0 1 0', '0,1,0'],
            displayAnswer: '0 1 0',
            placeholder: 'e.g. 0 1 0',
          },
          {
            id: 'de',
            label: 'Last two bits (after sbrk(-4096)): eqD eqE',
            points: 10,
            accepted: ['1 0', '1,0'],
            displayAnswer: '1 0',
            placeholder: 'e.g. 1 0',
          },
        ],
        counterfactual: {
          prompt: 'Part (b) (10 pts): Instead of `sbrk(-4096)`, suppose the program called `sbrk(-2 * 1024 * 1024)` (shrinking from `0x600000` to `0x400000`). Does `uvmdealloc()` need to call `demote()`? Answer Yes/No and explain in ONE sentence.',
          yesNoAnswer: 'no',
          points: 10,
          requiredGroups: [
            { label: '0x400000 is 2 MB-aligned / whole superpage removed', keywords: ['align', '0x400000', 'whole', 'entire', 'full', 'modulo', '% superpgsize'] },
            { label: 'uvmunmap() directly frees the entire superpage via superfree()', keywords: ['uvmunmap', 'superfree', 'directly', 'free'] },
          ],
          minGroups: 2,
          modelAnswer: 'No; because the new size 0x400000 is 2 MB-aligned, the entire second superpage is removed directly by uvmunmap() via superfree() without demotion.',
        },
        whyItMatters: 'Look how clean that is: `eqA=0` (4KB pages), `eqB=1` (same 1st superpage), `eqC=0` (different superpages!), `eqD=1` (1st superpage untouched!), `eqE=0` (2nd superpage was demoted to 512 4KB pages!).',
      },
    ],
  },

  {
    id: 'boss-3-nightmare',
    code: 'QUIZ 3',
    title: 'Combined COW & Superpages',
    subtitle: '15-min / 100-pt full-coverage mock quiz combining COW refcounts, anonymized symbols, TLB shootdowns, growproc(), and superpage fork/shrink.',
    difficulty: 'COMPREHENSIVE · 100 PTS',
    timeLimitSec: 900,
    focusTags: ['Anonymized Vars', 'OOM + Demote', 'TLB Shootdown', 'Unsigned Wrap', 'Full Mix'],
    challenges: [
      {
        id: 'b3-q1',
        sectorId: 'boss-3-nightmare',
        kind: 'select-one',
        points: 10,
        tag: 'Q1 · 10 PTS · TRAP CHECK',
        title: 'What happens if NSUPERPG is set to 24 (48 MB reserved) on 128 MB xv6?',
        prompt: 'If `kalloc.c` permanently reserves 24 superpages (48 MB) out of 128 MB RAM exclusively for `superalloc()`, which `cowtest` test fails first and why?',
        options: [
          { id: 'superpg', label: 'superpg fails because 24 superpages is too few for sbrk(8MB)' },
          { id: 'simple', label: 'simple fails because it allocates ~85.3 MB (2/3 of 128 MB) of 4 KB pages, exceeding the remaining 80 MB 4 KB pool' },
          { id: 'file', label: 'file fails because pipes require superpages' },
          { id: 'none', label: 'All tests pass because kalloc() automatically steals from supermem' },
        ],
        correctId: 'simple',
        whyItMatters: '128 - 48 = 80 MB < 85.3 MB (`simpletest`!). With `NSUPERPG = 8`, 112 MB remains (~27,843 4 KB pages), so `simpletest` passes with ~24 MB to spare!',
      },
      {
        id: 'b3-q2',
        sectorId: 'boss-3-nightmare',
        kind: 'code-blanks',
        points: 20,
        tag: 'Q2 · 20 PTS (5, 10, 5) · ANONYMIZED IDENTIFIERS (x / y / z)',
        title: 'Reference-Counted kfree() With Anonymized Variables',
        prompt: 'The lock is named `x`, the refcount array is `y`, and the index macro is `z(pa)`. Use ONLY these prompt-defined identifiers. Fill blanks (1), (2), and (3).',
        examTrapWarning: 'Symbol rule: Write x, y, and z(pa) — do not use kmem.lock, kmem.ref, or PA2IDX.',
        promptSymbols: [
          { name: 'x', meaning: 'spinlock protecting refcount array and freelist' },
          { name: 'y[]', meaning: 'int array of physical page reference counts' },
          { name: 'z(pa)', meaning: 'maps physical address pa to index in y[]' },
        ],
        codeTemplate: `void kfree(void *pa) {
  // ... alignment and bounds check passed ...
  acquire(&{{b1}});
  if(y[z(pa)] < 1)
    panic("kfree: ref");
  int n = {{b2}};
  release(&x);
  if({{b3}})
    return;
  memset(pa, 1, PGSIZE);
  // push pa onto freelist under &x
}`,
        blanks: [
          {
            id: 'b1',
            label: '(1)',
            points: 5,
            accepted: ['x'],
            displayAnswer: 'x',
            forbiddenSymbols: [{ symbol: 'kmem', reason: 'Prompt named the lock `x`, not `kmem.lock`.' }],
          },
          {
            id: 'b2',
            label: '(2)',
            points: 10,
            accepted: ['--y[z(pa)]', 'y[z(pa)] - 1'],
            displayAnswer: '--y[z(pa)]',
            forbiddenSymbols: [
              { symbol: 'kmem', reason: 'Prompt named the array `y`, NOT `kmem.ref`!' },
              { symbol: 'PA2IDX', reason: 'Prompt named the index macro `z(pa)`, NOT `PA2IDX(pa)`!' },
            ],
          },
          {
            id: 'b3',
            label: '(3)',
            points: 5,
            accepted: ['n > 0', 'n != 0', '0 < n'],
            displayAnswer: 'n > 0',
          },
        ],
        whyItMatters: 'Notice TWO wins here: (1) obeying prompt variable names `x, y, z` under pressure; (2) storing `n = --y[z(pa)]` INSIDE the lock and testing `n > 0` outside, NOT reading `y[z(pa)]` after `release(&x)` (which would race!).',
      },
      {
        id: 'b3-q3',
        sectorId: 'boss-3-nightmare',
        kind: 'one-sentence',
        points: 20,
        tag: 'Q3 · 20 PTS · ONE-SENTENCE INVARIANT',
        title: 'Why Omitting TLB Shootdowns Breaks on Multi-Threaded SMP',
        prompt: 'Limit to ONE sentence. In single-threaded xv6, `uvmcopy()` does not flush other CPUs’ TLBs after clearing `PTE_W`. What exact bug would occur if xv6 supported multi-threaded processes running on multiple CPUs simultaneously?',
        maxSentences: 1,
        requiredGroups: [
          { label: 'Another CPU caches stale writable TLB entry', keywords: ['stale', 'tlb', 'cached', 'another cpu', 'other cpu', 'other thread'] },
          { label: 'Writes to shared COW page without faulting / corrupts child', keywords: ['without faulting', 'no fault', 'overwrite', 'corrupt', 'shared', 'write'] },
        ],
        minGroups: 2,
        modelAnswer: 'Another CPU running a sibling thread in the same address space could use a stale writable TLB entry to overwrite the shared COW page without faulting, silently corrupting the forked child.',
        rubricNote: 'Connects: stale writable TLB entry on another CPU -> store succeeds without faulting -> silently corrupts shared frame.',
        whyItMatters: 'Connects TLB aliasing and flushing to COW fork.',
      },
      {
        id: 'b3-q4',
        sectorId: 'boss-3-nightmare',
        kind: 'hex-trace',
        points: 20,
        tag: 'Q4 · 20 PTS (5, 5, 10) · GROWPROC UNSIGNED WRAP + DEMOTE OOM',
        title: 'Trace growproc(n < 0) When demote() Fails Under OOM',
        prompt: 'Process has `sz = 0x400000` (with a superpage covering `[0x200000, 0x400000)`). Free 4 KB memory is exhausted, so `demote()` returns `-1` and `uvmdealloc()` returns `oldsz` unchanged (`0x400000`). Trace `growproc(-4096)` vs `growproc(0x80000004)` (`sbrk8000` test!).',
        setupBanner: 'sz = 0x400000 | demote() fails (returns -1) | Case 1: n = -4096 | Case 2: n = -2147483644 (0x80000004, wraps sz + n > sz in uint64!)',
        leftTitle: 'uvmdealloc(pt, oldsz, newsz)',
        leftCode: `if(newsz >= oldsz)
  return oldsz; // catches unsigned wrap!
uint64 a = PGROUNDUP(newsz);
if((a % SUPERPGSIZE) != 0 && issuper(pt, a)) {
  if(demote(pt, a) != 0)
    return oldsz; // OOM: abort!
}
uvmunmap(pt, a, ...);
return newsz;`,
        rightTitle: 'growproc(int n) for n < 0',
        rightCode: `uint64 newsz = uvmdealloc(p->pagetable, sz, sz + n);
if(newsz == sz && sz + n < sz)
  return -1; // demote OOM!
sz = newsz;
p->sz = sz;
return 0;`,
        fields: [
          {
            id: 'c1',
            label: '(a)(i) Return value of `growproc(-4096)` when `demote()` fails (`0` or `-1`):',
            points: 5,
            accepted: ['-1'],
            displayAnswer: '-1',
            placeholder: '0 or -1',
          },
          {
            id: 'c2',
            label: '(a)(ii) Value of `p->sz` after failed `growproc(-4096)` (hex):',
            points: 5,
            accepted: ['0x400000', '400000'],
            displayAnswer: '0x400000',
            placeholder: '0x...',
          },
          {
            id: 'c3',
            label: '(b) In `growproc`, why is `&& sz + n < sz` needed alongside `newsz == sz`? Write the exact condition `uvmdealloc()` hits when `sz + n` wraps unsigned (C expression from left snippet):',
            points: 10,
            accepted: ['newsz >= oldsz', 'sz + n >= sz'],
            displayAnswer: 'newsz >= oldsz',
            placeholder: 'C condition from uvmdealloc',
          },
        ],
        whyItMatters: '`usertests` `sbrk8000` passes `n = 0x80000004`, a negative 32-bit int that is sign-extended and wraps so `sz + n > sz`. `uvmdealloc()` returns `oldsz` as a no-op. Checking `sz + n < sz` distinguishes a real `demote()` OOM from wraparound.',
      },
      {
        id: 'b3-q5',
        sectorId: 'boss-3-nightmare',
        kind: 'test-output',
        points: 30,
        tag: 'Q5 · 30 PTS (20 + 10) · ULTIMATE COMBINED TEST',
        title: 'Ultimate Combined Test: COW Superpage + Fork + Demote + Partial Shrink',
        prompt: 'All 8 superpages are initially FREE. Process P starts with `sbrk(0) == 0x200000`, allocates 1 superpage `[0x200000, 0x400000)` (`*(int*)0x200000 = 7`), then forks Child C. Predict exact output.',
        codeTitle: 'quiz3_combined.c',
        code: `// Start: sbrk(0) == 0x200000, 8/8 superpages free.
char *s = sbrk(2 * 1024 * 1024); // maps superpage S0 at 0x200000 (7 free)
*(int*)s = 7;

int pid = fork(); // shares S0 with PTE_COW (ref[S0] = 2, still 7 free!)
if (pid == 0) {
  int before = (pgpte(s) == pgpte(s + 4096));
  *(int*)s = 42;  // COW write -> allocates S1! (ref[S0]=1, ref[S1]=1, 6 free)
  int after_w = (pgpte(s) == pgpte(s + 4096));
  sbrk(-4096);    // partial shrink -> demotes S1 to 512 4KB pages, frees S1!
  int after_s = (pgpte(s) == pgpte(s + 4096));
  printf("c=%d %d %d val=%d\\n", before, after_w, after_s, *(int*)s);
  exit(0);
}
wait(0);
int p_eq = (pgpte(s) == pgpte(s + 4096));
printf("p=%d val=%d\\n", p_eq, *(int*)s);`,
        outputFields: [
          {
            id: 'c_line',
            label: 'Line 1: c=____ val=____ (write as: 1 1 0 42)',
            points: 10,
            accepted: ['1 1 0 42', 'c=1 1 0 val=42'],
            displayAnswer: '1 1 0 42',
            placeholder: 'e.g. 1 1 0 42',
          },
          {
            id: 'p_line',
            label: 'Line 2: p=____ val=____ (write as: 1 7)',
            points: 10,
            accepted: ['1 7', 'p=1 val=7'],
            displayAnswer: '1 7',
            placeholder: 'e.g. 1 7',
          },
        ],
        counterfactual: {
          prompt: 'Part (b) (10 pts): Right after `wait(0)` returns (before P exits), how many of the 8 superpages are currently FREE (out of 8), and why? Answer in ONE sentence.',
          yesNoAnswer: undefined,
          points: 10,
          requiredGroups: [
            { label: '7 free superpages', keywords: ['7', 'seven'] },
            { label: 'Child’s S1 was freed on demote/exit; only Parent’s S0 remains', keywords: ['s0', 's1', 'parent', 'demot', 'free', 'exit', 'one'] },
          ],
          minGroups: 2,
          modelAnswer: '7 superpages are free because child’s S1 was freed when demote() replaced it with 4 KB pages (and child exited), leaving only parent’s S0 in use.',
        },
        whyItMatters: 'The outputs `1 1 0 42`, `1 7`, and `7 free` combine COW isolation, superpage demotion, and frame reclamation in one trace.',
      },
    ],
  },
];
