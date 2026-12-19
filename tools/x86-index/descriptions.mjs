// What each x86-64 instruction does, written for this package as pseudo-code,
// with an optional note for learners. The flags line is not written here: it
// is generated from Intel XED's data (see xed.mjs), so that it can't drift
// from what the processor does.
//
// Each entry is `mnemonic: effect` or `mnemonic: effect || note`. In an
// effect, `;` separates lines. Families whose names are built from parts
// (jcc, setcc, cmovcc, the SSE/AVX arithmetic) come from templates below.

export const GENERAL = `
mov: dest = src || Moving a 32-bit value into a register zeroes the upper half of the 64-bit register.
movzx: dest = zero_extend(src)
movsx: dest = sign_extend(src)
movsxd: dest = sign_extend(src)   (32 → 64 bits)
lea: dest = address of src || Computes the address only; memory is not read. Also handy for arithmetic: lea rax, [rdi + rsi*4 + 8].
xchg: tmp = dest; dest = src; src = tmp || With a memory operand it is atomic, as if locked.
xadd: tmp = dest + src; src = dest; dest = tmp
cmpxchg: if accumulator == dest: ZF = 1, dest = src; else: ZF = 0, accumulator = dest || The accumulator is al, ax, eax or rax, by size. With lock, this is compare-and-swap.
cmpxchg8b: if edx:eax == m64: ZF = 1, m64 = ecx:ebx; else: ZF = 0, edx:eax = m64
cmpxchg16b: if rdx:rax == m128: ZF = 1, m128 = rcx:rbx; else: ZF = 0, rdx:rax = m128 || The memory operand must be 16-byte aligned.
bswap: dest = dest with its bytes reversed
movbe: dest = src with its bytes reversed
push: rsp = rsp - 8; [rsp] = src
pop: dest = [rsp]; rsp = rsp + 8
pushfq: rsp = rsp - 8; [rsp] = rflags
pushf: rsp = rsp - 8; [rsp] = rflags
popfq: rflags = [rsp]; rsp = rsp + 8
popf: rflags = [rsp]; rsp = rsp + 8
lahf: ah = SF:ZF:0:AF:0:PF:1:CF
sahf: SF:ZF:_:AF:_:PF:_:CF = ah
add: dest = dest + src
adc: dest = dest + src + CF || Chain after add to add numbers wider than 64 bits.
sub: dest = dest - src
sbb: dest = dest - (src + CF) || Chain after sub to subtract numbers wider than 64 bits.
imul: one operand: rdx:rax = rax * src   (signed; by size); two: dest = dest * src; three: dest = src * imm || The one-operand form keeps the whole product; the others keep its low half.
mul: rdx:rax = rax * src   (unsigned; ah:al, dx:ax or edx:eax for smaller sizes)
idiv: rax = rdx:rax / src; rdx = rdx:rax % src   (signed; by size) || Sign-extend rax into rdx first with cqo (cdq for 32 bits). Dividing by zero, or a quotient too large, crashes the program.
div: rax = rdx:rax / src; rdx = rdx:rax % src   (unsigned; by size) || Zero rdx first (xor edx, edx). Dividing by zero, or a quotient too large, crashes the program.
inc: dest = dest + 1 || Unlike add, leaves CF unchanged.
dec: dest = dest - 1 || Unlike sub, leaves CF unchanged.
neg: dest = -dest
cmp: dest - src   (sets the flags; stores nothing) || Usually followed by a jcc, setcc or cmovcc.
and: dest = dest & src
or: dest = dest | src
xor: dest = dest ^ src || xor eax, eax is the usual way to set rax to 0.
not: dest = ~dest
test: dest & src   (sets the flags; stores nothing) || test rax, rax sets ZF when rax is 0 and SF when it is negative.
shl: dest = dest << count || The count is an immediate or cl, taken mod 64 (mod 32 below 64 bits). CF gets the last bit shifted out.
sal: dest = dest << count || The same instruction as shl.
shr: dest = dest >> count   (unsigned: fills with zeros) || The count is an immediate or cl. CF gets the last bit shifted out.
sar: dest = dest >> count   (signed: fills with the sign bit) || Divides by a power of two, rounding toward minus infinity.
rol: dest = rotate_left(dest, count)
ror: dest = rotate_right(dest, count)
rcl: CF:dest = rotate_left(CF:dest, count)
rcr: dest:CF = rotate_right(dest:CF, count)
shld: dest = (dest << count) | (src >> (size - count))
shrd: dest = (dest >> count) | (src << (size - count))
bt: CF = bit (index) of dest || The index is src; for a register it is taken mod the operand size.
bts: CF = bit (index) of dest; that bit = 1
btr: CF = bit (index) of dest; that bit = 0
btc: CF = bit (index) of dest; that bit = !that bit
bsf: dest = index of the lowest set bit of src || If src is 0, ZF is set and dest is undefined. Prefer tzcnt.
bsr: dest = index of the highest set bit of src || If src is 0, ZF is set and dest is undefined. Prefer lzcnt.
popcnt: dest = number of set bits in src
lzcnt: dest = number of leading zero bits in src || Gives the operand size (64, 32 or 16) when src is 0. On CPUs without LZCNT it runs as bsr.
tzcnt: dest = number of trailing zero bits in src || Gives the operand size when src is 0. On CPUs without BMI1 it runs as bsf.
andn: dest = ~src1 & src2
bextr: dest = (src1 >> start) & ((1 << len) - 1) || start is bits 7:0 of src2, len bits 15:8.
blsi: dest = src & -src   (isolates the lowest set bit)
blsmsk: dest = src ^ (src - 1)   (mask up to the lowest set bit)
blsr: dest = src & (src - 1)   (clears the lowest set bit)
bzhi: dest = src1 with the bits from index src2 upward cleared
mulx: dest1:dest2 = rdx * src   (unsigned; dest1 gets the high half) || Leaves the flags alone, so it can sit between adcx and adox chains.
pdep: dest = low bits of src1, deposited at the set bits of mask src2
pext: dest = bits of src1 at the set bits of mask src2, packed into the low bits
rorx: dest = rotate_right(src, imm) || Leaves the flags alone.
sarx: dest = src1 >> src2   (signed) || Leaves the flags alone.
shlx: dest = src1 << src2 || Leaves the flags alone.
shrx: dest = src1 >> src2   (unsigned) || Leaves the flags alone.
adcx: dest = dest + src + CF   (unsigned; only CF is read and written)
adox: dest = dest + src + OF   (unsigned; only OF is read and written) || A second carry chain, independent of adcx's.
crc32: dest = crc32c(dest, src)
cbw: ax = sign_extend(al)
cwde: eax = sign_extend(ax)
cdqe: rax = sign_extend(eax)
cwd: dx:ax = sign_extend(ax)
cdq: edx:eax = sign_extend(eax) || Use before a 32-bit idiv.
cqo: rdx:rax = sign_extend(rax) || Use before a 64-bit idiv.
jmp: rip = target
call: push(address of the next instruction); rip = target || rsp must be a multiple of 16 just before calling a C function.
ret: rip = pop(); with imm: then rsp = rsp + imm
leave: rsp = rbp; rbp = pop() || Undoes push rbp / mov rbp, rsp.
enter: push(rbp); rbp = rsp; rsp = rsp - size || Slower than writing the three instructions out.
loop: rcx = rcx - 1; if rcx != 0: jump || Slower than dec rcx / jnz on most CPUs.
loope: rcx = rcx - 1; if rcx != 0 and ZF = 1: jump
loopz: rcx = rcx - 1; if rcx != 0 and ZF = 1: jump
loopne: rcx = rcx - 1; if rcx != 0 and ZF = 0: jump
loopnz: rcx = rcx - 1; if rcx != 0 and ZF = 0: jump
jrcxz: if rcx == 0: jump
jecxz: if ecx == 0: jump
movsb: byte [rdi] = byte [rsi]; rsi ± 1; rdi ± 1 || ± is + when DF = 0 (the default). With rep, repeats rcx times, like memcpy.
movsw: word [rdi] = word [rsi]; rsi ± 2; rdi ± 2 || With rep, repeats rcx times.
movsq: qword [rdi] = qword [rsi]; rsi ± 8; rdi ± 8 || With rep, repeats rcx times.
cmpsb: byte [rsi] - byte [rdi]   (sets the flags, as cmp); rsi ± 1; rdi ± 1 || With repe, stops at the first difference.
cmpsw: word [rsi] - word [rdi]   (sets the flags, as cmp); rsi ± 2; rdi ± 2
cmpsq: qword [rsi] - qword [rdi]   (sets the flags, as cmp); rsi ± 8; rdi ± 8
scasb: al - byte [rdi]   (sets the flags, as cmp); rdi ± 1 || repne scasb finds the first byte equal to al, as strlen does with al = 0.
scasw: ax - word [rdi]   (sets the flags, as cmp); rdi ± 2
scasd: eax - dword [rdi]   (sets the flags, as cmp); rdi ± 4
scasq: rax - qword [rdi]   (sets the flags, as cmp); rdi ± 8
lodsb: al = byte [rsi]; rsi ± 1
lodsw: ax = word [rsi]; rsi ± 2
lodsd: eax = dword [rsi]; rsi ± 4
lodsq: rax = qword [rsi]; rsi ± 8
stosb: byte [rdi] = al; rdi ± 1 || rep stosb fills rcx bytes with al, like memset.
stosw: word [rdi] = ax; rdi ± 2
stosd: dword [rdi] = eax; rdi ± 4
stosq: qword [rdi] = rax; rdi ± 8
rep: while rcx != 0: run the string instruction; rcx = rcx - 1
repe: while rcx != 0: run the string comparison; rcx = rcx - 1; stop if ZF = 0
repz: while rcx != 0: run the string comparison; rcx = rcx - 1; stop if ZF = 0
repne: while rcx != 0: run the string comparison; rcx = rcx - 1; stop if ZF = 1
repnz: while rcx != 0: run the string comparison; rcx = rcx - 1; stop if ZF = 1
lock: run the next read-modify-write instruction atomically || Works with add, sub, inc, dec, and, or, xor, not, neg, xadd, cmpxchg and bts/btr/btc, on a memory destination.
clc: CF = 0
stc: CF = 1
cmc: CF = !CF
cld: DF = 0   (string instructions count up) || DF is 0 on entry to every function, by the calling convention.
std: DF = 1   (string instructions count down) || Clear it again with cld before returning or calling.
cli: IF = 0   (privileged)
sti: IF = 1   (privileged)
nop: nothing
pause: nothing; hints that this is a spin-wait loop
hlt: halt until the next interrupt   (privileged)
int: raise software interrupt imm
int3: raise a breakpoint trap || A debugger stops here.
syscall: call the kernel: rax = number; rdi, rsi, rdx, r10, r8, r9 = arguments || rcx and r11 are overwritten; the result comes back in rax.
sysret: return from the kernel to user mode   (privileged)
cpuid: eax, ebx, ecx, edx = processor information for leaf eax (and subleaf ecx)
rdtsc: edx:eax = time-stamp counter
rdtscp: edx:eax = time-stamp counter; ecx = processor id
rdrand: dest = hardware random number; CF = 1 if one was available || Retry while CF = 0.
rdseed: dest = hardware random seed; CF = 1 if one was available || Retry while CF = 0.
lfence: wait until every earlier instruction has completed
mfence: order every earlier load and store before every later one
sfence: order every earlier store before every later one
prefetcht0: hint: load the cache line into every cache level
prefetcht1: hint: load the cache line into level 2 and above
prefetcht2: hint: load the cache line into level 3 and above
prefetchnta: hint: load the cache line, keeping it out of the way
prefetchw: hint: load the cache line, to write it
clflush: write back and evict the cache line at the address
clflushopt: write back and evict the cache line at the address   (weaker ordering than clflush)
xlatb: al = byte [rbx + al]
ud2: raise an invalid-opcode exception || Marks code that should never run.
endbr64: nothing; marks a valid target of an indirect jump or call (CET)
emms: empty the MMX state, so x87 code can run again
movd: dest = src   (32 bits; an XMM destination gets its other bits zeroed)
movq: dest = src   (64 bits; an XMM destination gets its upper half zeroed)
movnti: dest = src   (bypassing the caches)
ldmxcsr: mxcsr = src
stmxcsr: dest = mxcsr
comiss: compare dest[0] with src[0] (floats), setting ZF, PF, CF like an unsigned cmp || Then use ja, jb, je... PF = 1 means one was NaN. Signals on any NaN; ucomiss only on signalling ones.
comisd: compare dest[0] with src[0] (doubles), setting ZF, PF, CF like an unsigned cmp || Then use ja, jb, je... PF = 1 means one was NaN. Signals on any NaN; ucomisd only on signalling ones.
ucomiss: compare dest[0] with src[0] (floats), setting ZF, PF, CF like an unsigned cmp || Then use ja, jb, je... PF = 1 means one was NaN.
ucomisd: compare dest[0] with src[0] (doubles), setting ZF, PF, CF like an unsigned cmp || Then use ja, jb, je... PF = 1 means one was NaN.
cvtsi2ss: dest[0] = float(src)   (src is a 32- or 64-bit integer) || Write dword or qword before a memory operand.
cvtsi2sd: dest[0] = double(src)   (src is a 32- or 64-bit integer) || Write dword or qword before a memory operand.
cvtss2si: dest = round(src[0])   (float to integer, by the MXCSR rounding mode)
cvtsd2si: dest = round(src[0])   (double to integer, by the MXCSR rounding mode)
cvttss2si: dest = truncate(src[0])   (float to integer, toward zero) || What a C cast does.
cvttsd2si: dest = truncate(src[0])   (double to integer, toward zero) || What a C cast does.
cvtss2sd: dest[0] = double(src[0])
cvtsd2ss: dest[0] = float(src[0])
cvtps2pd: dest[i] = double(src[i])   (2 floats → 2 doubles)
cvtpd2ps: dest[i] = float(src[i])   (2 doubles → 2 floats; upper half zeroed)
cvtdq2ps: dest[i] = float(src[i])   (4 int32 → 4 floats)
cvtps2dq: dest[i] = round(src[i])   (4 floats → 4 int32)
cvttps2dq: dest[i] = truncate(src[i])   (4 floats → 4 int32)
cvtdq2pd: dest[i] = double(src[i])   (2 int32 → 2 doubles)
cvtpd2dq: dest[i] = round(src[i])   (2 doubles → 2 int32)
cvttpd2dq: dest[i] = truncate(src[i])   (2 doubles → 2 int32)
cvtph2ps: dest[i] = float(src[i])   (half precision → single)
cvtps2ph: dest[i] = half(src[i])   (single → half precision, rounding by imm)
movaps: dest = src   (128 bits) || A memory operand must be aligned to the register size (16 bytes for xmm, 32 for ymm), or the program crashes.
movups: dest = src   (128 bits, any alignment)
movapd: dest = src   (128 bits) || A memory operand must be aligned to the register size (16 bytes for xmm, 32 for ymm), or the program crashes.
movupd: dest = src   (128 bits, any alignment)
movss: dest[0] = src[0]   (float) || Loading from memory zeroes lanes 1–3; between registers they are kept.
movsd: with XMM operands: dest[0] = src[0]   (double); with none: dword [rdi] = dword [rsi], rsi ± 4, rdi ± 4 || Loading from memory zeroes the upper lane; between registers it is kept.
movhlps: dest[0..1] = src[2..3]
movlhps: dest[2..3] = src[0..1]
movhps: high 64 bits of the register = 64 bits of memory, or the reverse
movlps: low 64 bits of the register = 64 bits of memory, or the reverse
movhpd: high double of the register = memory, or the reverse
movlpd: low double of the register = memory, or the reverse
movmskps: dest = sign bits of the 4 floats of src
movmskpd: dest = sign bits of the 2 doubles of src
movdqa: dest = src   (128 bits) || A memory operand must be aligned to the register size (16 bytes for xmm, 32 for ymm), or the program crashes.
movdqu: dest = src   (128 bits, any alignment)
movntdq: [dest] = src   (bypassing the caches)
movntps: [dest] = src   (bypassing the caches)
lddqu: dest = src   (128 bits, any alignment)
movddup: dest[0] = dest[1] = src[0]   (doubles)
movshdup: dest = src[1], src[1], src[3], src[3]   (floats)
movsldup: dest = src[0], src[0], src[2], src[2]   (floats)
movdq2q: mm = low 64 bits of xmm
movq2dq: xmm = mm, upper half zeroed
cmpss: dest[0] = (dest[0] pred src[0]) ? all ones : 0   (floats; pred from imm)
cmpsd: with XMM operands: dest[0] = (dest[0] pred src[0]) ? all ones : 0   (doubles; pred from imm); with none: dword [rsi] - dword [rdi] (sets the flags), rsi ± 4, rdi ± 4
cmpps: dest[i] = (dest[i] pred src[i]) ? all ones : 0   (floats; pred from imm)
cmppd: dest[i] = (dest[i] pred src[i]) ? all ones : 0   (doubles; pred from imm)
ptest: ZF = ((dest & src) == 0); CF = ((~dest & src) == 0)
pmovmskb: dest = sign bit of each byte of src
pshufb: dest[i] = (src[i] & 0x80) ? 0 : dest[src[i] & 15]   (bytes)
pshufd: dest[i] = src[imm bits 2i+1:2i]   (dwords)
pshufhw: shuffle the high 4 words by imm; low 4 copied
pshuflw: shuffle the low 4 words by imm; high 4 copied
palignr: dest = bytes of (dest:src) >> (imm * 8)
psadbw: dest = sum of |dest[i] - src[i]| over each group of 8 unsigned bytes
pmaddwd: dest[i] = a[2i] * b[2i] + a[2i+1] * b[2i+1]   (signed words → dwords)
pmaddubsw: dest[i] = saturate(a[2i] * b[2i] + a[2i+1] * b[2i+1])   (unsigned bytes × signed bytes → words)
pmulhrsw: dest[i] = (dest[i] * src[i] + 0x4000) >> 15   (signed words)
pmuludq: dest[i] = dest[2i] * src[2i]   (unsigned dwords → qwords)
pmuldq: dest[i] = dest[2i] * src[2i]   (signed dwords → qwords)
phminposuw: dest[0] = smallest unsigned word of src; dest[1] = its index
mpsadbw: sums of absolute byte differences at eight offsets, chosen by imm
pcmpestri: ecx = index found by comparing explicit-length strings (eax, edx hold the lengths; mode in imm)
pcmpestrm: xmm0 = mask from comparing explicit-length strings (eax, edx hold the lengths; mode in imm)
pcmpistri: ecx = index found by comparing NUL-terminated strings (mode in imm)
pcmpistrm: xmm0 = mask from comparing NUL-terminated strings (mode in imm)
pclmulqdq: dest = carry-less product of the qwords chosen by imm
insertps: insert a float from src into dest, and zero lanes, as imm says
extractps: dest = src[imm]   (float, as raw bits)
aesenc: dest = one AES encryption round of dest with round key src
aesenclast: dest = the last AES encryption round of dest with round key src
aesdec: dest = one AES decryption round of dest with round key src
aesdeclast: dest = the last AES decryption round of dest with round key src
aesimc: dest = InvMixColumns(src)
aeskeygenassist: dest = AES key-expansion step of src with round constant imm
sha1rnds4: four SHA-1 rounds
sha1nexte: SHA-1 state variable E after four rounds
sha1msg1: first step of the SHA-1 message schedule
sha1msg2: second step of the SHA-1 message schedule
sha256rnds2: two SHA-256 rounds   (xmm0 holds the message words)
sha256msg1: first step of the SHA-256 message schedule
sha256msg2: second step of the SHA-256 message schedule
vmovss: dest[0] = src[0]   (float) || VEX form: with three operands, lanes 1–3 come from src1.
vmovsd: dest[0] = src[0]   (double) || VEX form: with three operands, lane 1 comes from src1.
vcmpss: dest[0] = (src1[0] pred src2[0]) ? all ones : 0   (floats; pred from imm); other lanes copied from src1
vcmpsd: dest[0] = (src1[0] pred src2[0]) ? all ones : 0   (doubles; pred from imm); other lanes copied from src1
vcvtss2sd: dest[0] = double(src2[0]); dest[1] = src1[1]
vcvtsd2ss: dest[0] = float(src2[0]); dest[1..3] = src1[1..3]
vcvtsi2ss: dest[0] = float(src2); dest[1..3] = src1[1..3]   (src2 is a 32- or 64-bit integer)
vcvtsi2sd: dest[0] = double(src2); dest[1] = src1[1]   (src2 is a 32- or 64-bit integer)
vzeroupper: zero bits 128 and up of every vector register || Use it after AVX code, before calling or returning to code that uses SSE.
vzeroall: zero every vector register
vperm2f128: each half of dest = a half of src1 or src2, or zero, as imm says
vperm2i128: each half of dest = a half of src1 or src2, or zero, as imm says
vpermd: dest[i] = src2[src1[i] & 7]   (dwords, across the whole ymm)
vpermq: dest[i] = src[imm bits 2i+1:2i]   (qwords, across the whole ymm)
vpermps: dest[i] = src2[src1[i] & 7]   (floats, across the whole ymm)
vpermilps: dest[i] = src1[selector i]   (floats, within each 128-bit half)
vpermilpd: dest[i] = src1[selector i]   (doubles, within each 128-bit half)
vbroadcastss: dest[i] = src[0]   (floats)
vbroadcastsd: dest[i] = src[0]   (doubles)
vbroadcastf128: both halves of dest = src   (128 bits)
vpbroadcastb: dest[i] = src[0]   (bytes)
vpbroadcastw: dest[i] = src[0]   (words)
vpbroadcastd: dest[i] = src[0]   (dwords)
vpbroadcastq: dest[i] = src[0]   (qwords)
vextractf128: dest = half imm of src
vextracti128: dest = half imm of src
vinsertf128: dest = src1, with half imm replaced by src2
vinserti128: dest = src1, with half imm replaced by src2
vpblendd: dest[i] = imm bit i ? src2[i] : src1[i]   (dwords)
vpsllvd: dest[i] = src1[i] << src2[i]   (dwords)
vpsllvq: dest[i] = src1[i] << src2[i]   (qwords)
vpsrlvd: dest[i] = src1[i] >> src2[i]   (dwords, unsigned)
vpsrlvq: dest[i] = src1[i] >> src2[i]   (qwords, unsigned)
vpgatherdd: dest[i] = [base + index[i] * scale] where mask[i] is set   (dwords)
vpgatherqq: dest[i] = [base + index[i] * scale] where mask[i] is set   (qwords)
vgatherdps: dest[i] = [base + index[i] * scale] where mask[i] is set   (floats)
vgatherdpd: dest[i] = [base + index[i] * scale] where mask[i] is set   (doubles)
`

// The condition codes, as jcc, setcc and cmovcc test them, and what each
// means after `cmp a, b`.
export const CONDITIONS = {
  o: ["OF = 1", "the signed result overflowed"],
  no: ["OF = 0", "the signed result did not overflow"],
  b: ["CF = 1", "a < b (unsigned)"],
  c: ["CF = 1", "a < b (unsigned)"],
  nae: ["CF = 1", "a < b (unsigned)"],
  nb: ["CF = 0", "a >= b (unsigned)"],
  nc: ["CF = 0", "a >= b (unsigned)"],
  ae: ["CF = 0", "a >= b (unsigned)"],
  e: ["ZF = 1", "a == b"],
  z: ["ZF = 1", "a == b; after test x, x: x == 0"],
  ne: ["ZF = 0", "a != b"],
  nz: ["ZF = 0", "a != b; after test x, x: x != 0"],
  be: ["CF = 1 or ZF = 1", "a <= b (unsigned)"],
  na: ["CF = 1 or ZF = 1", "a <= b (unsigned)"],
  a: ["CF = 0 and ZF = 0", "a > b (unsigned)"],
  nbe: ["CF = 0 and ZF = 0", "a > b (unsigned)"],
  s: ["SF = 1", "a - b is negative; after test x, x: x < 0"],
  ns: ["SF = 0", "a - b is not negative; after test x, x: x >= 0"],
  p: ["PF = 1", "the low byte of a - b has an even number of set bits"],
  pe: ["PF = 1", "the low byte of a - b has an even number of set bits"],
  np: ["PF = 0", "the low byte of a - b has an odd number of set bits"],
  po: ["PF = 0", "the low byte of a - b has an odd number of set bits"],
  l: ["SF != OF", "a < b (signed)"],
  nge: ["SF != OF", "a < b (signed)"],
  ge: ["SF = OF", "a >= b (signed)"],
  nl: ["SF = OF", "a >= b (signed)"],
  le: ["ZF = 1 or SF != OF", "a <= b (signed)"],
  ng: ["ZF = 1 or SF != OF", "a <= b (signed)"],
  g: ["ZF = 0 and SF = OF", "a > b (signed)"],
  nle: ["ZF = 0 and SF = OF", "a > b (signed)"]
}

export function conditional() {
  const out = {}
  for (const [cc, [test, after]] of Object.entries(CONDITIONS)) {
    out["j" + cc] = [`if ${test}: jump`, `After cmp a, b: jumps when ${after}.`]
    out["set" + cc] = [`dest = (${test}) ? 1 : 0   (byte)`, `After cmp a, b: 1 when ${after}. Use movzx to widen it.`]
    out["cmov" + cc] = [`if ${test}: dest = src`, `After cmp a, b: moves when ${after}. A memory source is read even when nothing moves.`]
  }
  return out
}

// --- SSE and AVX, by parts.

// `{d}`, `{a}` and `{b}` stand for the destination and the two sources: dest,
// dest and src in SSE; dest, src1 and src2 in the VEX (AVX) form.
const FP_OPS = {
  add: "{d}[i] = {a}[i] + {b}[i]",
  sub: "{d}[i] = {a}[i] - {b}[i]",
  mul: "{d}[i] = {a}[i] * {b}[i]",
  div: "{d}[i] = {a}[i] / {b}[i]",
  max: "{d}[i] = max({a}[i], {b}[i])",
  min: "{d}[i] = min({a}[i], {b}[i])",
  sqrt: "{d}[i] = sqrt({b}[i])",
  rcp: "{d}[i] ≈ 1 / {b}[i]   (about 12 bits of precision)",
  rsqrt: "{d}[i] ≈ 1 / sqrt({b}[i])   (about 12 bits of precision)",
  and: "{d} = {a} & {b}   (bitwise)",
  andn: "{d} = ~{a} & {b}   (bitwise)",
  or: "{d} = {a} | {b}   (bitwise)",
  xor: "{d} = {a} ^ {b}   (bitwise)",
  round: "{d}[i] = round({b}[i])   (imm: 0 nearest, 1 down, 2 up, 3 toward zero)",
  cmp: "{d}[i] = ({a}[i] pred {b}[i]) ? all ones : 0   (pred from imm)",
  cmpeq: "{d}[i] = ({a}[i] == {b}[i]) ? all ones : 0",
  cmplt: "{d}[i] = ({a}[i] < {b}[i]) ? all ones : 0",
  cmple: "{d}[i] = ({a}[i] <= {b}[i]) ? all ones : 0",
  cmpneq: "{d}[i] = ({a}[i] != {b}[i]) ? all ones : 0",
  cmpnlt: "{d}[i] = !({a}[i] < {b}[i]) ? all ones : 0",
  cmpnle: "{d}[i] = !({a}[i] <= {b}[i]) ? all ones : 0",
  addsub: "{d}[i] = {a}[i] - {b}[i] for even i, {a}[i] + {b}[i] for odd i",
  hadd: "{d} = sums of adjacent pairs: {a}[0]+{a}[1], ..., then {b}[0]+{b}[1], ...",
  hsub: "{d} = differences of adjacent pairs: {a}[0]-{a}[1], ..., then {b}[0]-{b}[1], ...",
  dp: "{d} = dot product of {a} and {b}, over the lanes chosen by imm",
  shuf: "{d} = lanes of {a} (low half) and {b} (high half), chosen by imm",
  unpckl: "{d} = {a}[0], {b}[0], {a}[1], {b}[1], ...   (interleaves the low halves)",
  unpckh: "{d} = interleaved high halves of {a} and {b}",
  blend: "{d}[i] = imm bit i ? {b}[i] : {a}[i]",
  blendv: "{d}[i] = sign of mask[i] ? {b}[i] : {a}[i]   (in SSE the mask is xmm0)"
}
const FP_KIND = {
  ps: ["floats", "4 floats, 8 in ymm"],
  pd: ["doubles", "2 doubles, 4 in ymm"],
  ss: ["float", "lane 0"],
  sd: ["double", "lane 0"]
}

const INT_OPS = {
  add: "{d}[i] = {a}[i] + {b}[i]   (wraps around)",
  sub: "{d}[i] = {a}[i] - {b}[i]   (wraps around)",
  adds: "{d}[i] = saturate({a}[i] + {b}[i])   (signed)",
  subs: "{d}[i] = saturate({a}[i] - {b}[i])   (signed)",
  addus: "{d}[i] = saturate({a}[i] + {b}[i])   (unsigned)",
  subus: "{d}[i] = saturate({a}[i] - {b}[i])   (unsigned; stops at 0)",
  mull: "{d}[i] = low half of {a}[i] * {b}[i]",
  mulh: "{d}[i] = high half of {a}[i] * {b}[i]   (signed)",
  mulhu: "{d}[i] = high half of {a}[i] * {b}[i]   (unsigned)",
  sll: "{d}[i] = {a}[i] << count   (count is imm, or the low qword of {b})",
  srl: "{d}[i] = {a}[i] >> count   (unsigned; count is imm, or the low qword of {b})",
  sra: "{d}[i] = {a}[i] >> count   (signed; count is imm, or the low qword of {b})",
  cmpeq: "{d}[i] = ({a}[i] == {b}[i]) ? all ones : 0",
  cmpgt: "{d}[i] = ({a}[i] > {b}[i]) ? all ones : 0   (signed)",
  maxs: "{d}[i] = max({a}[i], {b}[i])   (signed)",
  maxu: "{d}[i] = max({a}[i], {b}[i])   (unsigned)",
  mins: "{d}[i] = min({a}[i], {b}[i])   (signed)",
  minu: "{d}[i] = min({a}[i], {b}[i])   (unsigned)",
  abs: "{d}[i] = |{b}[i]|",
  sign: "{d}[i] = {b}[i] < 0 ? -{a}[i] : {b}[i] == 0 ? 0 : {a}[i]",
  avg: "{d}[i] = ({a}[i] + {b}[i] + 1) >> 1   (unsigned)",
  hadd: "{d} = sums of adjacent pairs of {a}, then of {b}",
  hsub: "{d} = differences of adjacent pairs of {a}, then of {b}",
  hadds: "{d} = saturated sums of adjacent pairs of {a}, then of {b}",
  hsubs: "{d} = saturated differences of adjacent pairs of {a}, then of {b}",
  extr: "dest = src[imm]   (zero-extended into a general register)",
  insr: "{d} = {a} with lane imm replaced by {b}"
}
const INT_KIND = {
  b: "16 bytes, 32 in ymm", w: "8 words, 16 in ymm", d: "4 dwords, 8 in ymm", q: "2 qwords, 4 in ymm",
  sb: "16 signed bytes", sw: "8 signed words", usb: "16 unsigned bytes", usw: "8 unsigned words"
}
const WIDTH = {b: "bytes", w: "words", d: "dwords", q: "qwords"}

const PACK = {
  packsswb: "{d} = saturate_to_int8 of each word of {a}, then of {b}",
  packssdw: "{d} = saturate_to_int16 of each dword of {a}, then of {b}",
  packuswb: "{d} = saturate_to_uint8 of each word of {a}, then of {b}",
  packusdw: "{d} = saturate_to_uint16 of each dword of {a}, then of {b}"
}

const SSE = {d: "dest", a: "dest", b: "src"}
const VEX = {d: "dest", a: "src1", b: "src2"}
const fill = (template, names) => template.replace(/\{(\w)\}/g, (_, k) => names[k])
const VEX_NOTE = "VEX form: the bits above the result are zeroed, up to the full vector register."
const THREE = "The first source isn't overwritten."

// Adds the lane count to an effect, inside its trailing parentheses if any.
function withKind(effect, kind) {
  return /   \([^()]*\)$/.test(effect) ? effect.replace(/\)$/, `; ${kind})`) : `${effect}   (${kind})`
}

/** [effect, note] for an SSE or AVX mnemonic built from parts, or undefined.
 * `shape` says how many operands the VEX form takes, and whether it writes a
 * vector register. */
export function describeVector(name, known, shape = {operands: 3, vectorDest: true}) {
  const m3 = /^vf(n?)m(add|sub)(132|213|231)(ps|pd|ss|sd)$/.exec(name)
  if (m3) {
    const [x, y, z] = m3[3].split("").map((d) => ["dest", "src2", "src3"][+d - 1])
    const lane = m3[4][0] == "s" ? "[0]" : "[i]"
    return [`dest${lane} = ${m3[1] ? "-" : ""}(${x}${lane} * ${y}${lane}) ${m3[2] == "add" ? "+" : "-"} ${z}${lane}   (${FP_KIND[m3[4]][1]}, rounded once)`,
      "The digits say which operands are multiplied: 231 is src2 × src3, then dest is added."]
  }
  const vex = name.startsWith("v")
  const base = vex ? name.slice(1) : name
  // A VEX instruction with two operands (vsqrtps, vpabsb) reads only src.
  const names = vex && shape.operands >= 3 ? VEX : SSE
  // The VEX note matters only where a vector register is written.
  const writesVector = (effect) => vex && shape.vectorDest && /^dest\b/.test(effect)
  const out = (effect, note = "") => [effect, writesVector(effect) ? [note, VEX_NOTE].filter(Boolean).join(" ") : note]
  if (vex && known[base]) {
    const [effect, note] = known[base]
    // An SSE instruction that reads dest gets a third operand in VEX: what it
    // read from dest comes from src1, and src becomes src2.
    const at = effect.indexOf(" = ")
    if (shape.operands < 3 || at < 0 || !/\bdest\b/.test(effect.slice(at))) return out(effect, note)
    const rhs = effect.slice(at).replace(/\bsrc\b/g, "src2").replace(/\bdest\b/g, "src1")
    return out(effect.slice(0, at) + rhs, [note, THREE].filter(Boolean).join(" "))
  }
  let m = /^(.*?)(ps|pd|ss|sd)$/.exec(base)
  if (m && FP_OPS[m[1]]) {
    const [, op, kind] = m
    const effect = fill(FP_OPS[op], names)
    if (kind == "ss" || kind == "sd") {
      const rest = vex ? "other lanes copied from src1" : "other lanes of dest unchanged"
      return out(`${withKind(effect.replace(/\[i\]/g, "[0]"), FP_KIND[kind][0])}; ${rest}`)
    }
    return out(withKind(effect, FP_KIND[kind][1]))
  }
  if (PACK[base]) return out(fill(PACK[base], names))
  m = /^punpck([lh])(bw|wd|dq|qdq)$/.exec(base)
  if (m) return out(fill(`{d} = {a}[0], {b}[0], {a}[1], {b}[1], ... from the ${m[1] == "l" ? "low" : "high"} halves   (${WIDTH[m[2][0]] ?? "qwords"})`, names))
  m = /^pmov([sz])x([bwd])([wdq])$/.exec(base)
  if (m) return out(`dest[i] = ${m[1] == "s" ? "sign" : "zero"}_extend(src[i])   (${WIDTH[m[2]]} → ${WIDTH[m[3]]})`)
  m = /^p(blendv?)(b|w)$/.exec(base)
  if (m) return out(withKind(fill(m[1] == "blendv" ? FP_OPS.blendv : FP_OPS.blend, names), WIDTH[m[2]]))
  if (base == "pslldq") return out(fill("{d} = {a} << (imm * 8)   (whole register, by bytes)", names))
  if (base == "psrldq") return out(fill("{d} = {a} >> (imm * 8)   (whole register, by bytes)", names))
  if (/^p(and|andn|or|xor)$/.test(base)) return out(fill(FP_OPS[base.slice(1)], names))
  if (base.startsWith("p")) {
    for (let end = base.length - 1; end > 1; end--) {
      const op = base.slice(1, end), kind = base.slice(end)
      if (INT_OPS[op] && INT_KIND[kind]) return out(withKind(fill(INT_OPS[op], names), INT_KIND[kind]))
    }
  }
  return undefined
}
