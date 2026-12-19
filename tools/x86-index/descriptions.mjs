// One-line descriptions of the x86-64 instructions, written for this package.
// Each entry is "mnemonic: summary", optionally followed by " | flags" where
// flags says which status flags the instruction changes. The operand forms come
// from NASM's instruction table; see build.mjs.
//
// The SSE and AVX families are described by rules (describeVector) rather than
// one by one, because their names are built from parts: `v` + operation +
// `ps`/`pd`/`ss`/`sd`, or `p` + operation + `b`/`w`/`d`/`q`.

const ARITH = "OF SF ZF AF CF PF set by the result"
const LOGIC = "CF and OF cleared; SF ZF PF set by the result; AF undefined"

export const GENERAL = `
mov: Copy the source operand into the destination. | none
movzx: Copy a smaller source into a larger register, filling the upper bits with zeros. | none
movsx: Copy a smaller source into a larger register, extending its sign bit. | none
movsxd: Copy a 32-bit source into a 64-bit register, extending its sign bit. | none
lea: Load the address computed by a memory operand into a register, without accessing memory. | none
xchg: Exchange the two operands. With a memory operand it is implicitly locked. | none
xadd: Exchange the operands, then store their sum in the destination. | ${ARITH}
cmpxchg: Compare al/ax/eax/rax with the destination; if equal, store the source there, otherwise load the destination into the accumulator. | ${ARITH} (as cmp)
cmpxchg8b: Compare edx:eax with a 64-bit memory operand; if equal, store ecx:ebx there, otherwise load it into edx:eax. | ZF set if equal
cmpxchg16b: Compare rdx:rax with a 128-bit memory operand; if equal, store rcx:rbx there, otherwise load it into rdx:rax. | ZF set if equal
bswap: Reverse the byte order of a 32- or 64-bit register. | none
movbe: Copy data, reversing the byte order. | none
push: Decrement rsp and store the operand at the new top of the stack. | none
pop: Load the value at the top of the stack into the operand, then increment rsp. | none
pushf: Push the flags register onto the stack. | none
pushfq: Push rflags onto the stack. | none
popf: Pop the top of the stack into the flags register. | all flags loaded from the stack
popfq: Pop the top of the stack into rflags. | all flags loaded from the stack
lahf: Load SF, ZF, AF, PF and CF into ah. | none
sahf: Store ah into SF, ZF, AF, PF and CF. | SF ZF AF PF CF loaded from ah
add: Add the source to the destination. | ${ARITH}
adc: Add the source and the carry flag to the destination. | ${ARITH}
sub: Subtract the source from the destination. | ${ARITH}
sbb: Subtract the source and the carry flag from the destination. | ${ARITH}
imul: Signed multiply. With one operand, rdx:rax = rax × operand (by size); with two, dest *= src; with three, dest = src × imm. | CF and OF set if the result was truncated; SF ZF AF PF undefined
mul: Unsigned multiply of al/ax/eax/rax by the operand; the double-width result goes to ah:al, dx:ax, edx:eax or rdx:rax. | CF and OF set if the upper half is not zero; SF ZF AF PF undefined
idiv: Signed divide of rdx:rax (by size) by the operand: quotient in rax, remainder in rdx. Sign-extend rax into rdx first (cqo). | all undefined
div: Unsigned divide of rdx:rax (by size) by the operand: quotient in rax, remainder in rdx. Clear rdx first. | all undefined
inc: Add 1 to the operand. | OF SF ZF AF PF set by the result; CF unchanged
dec: Subtract 1 from the operand. | OF SF ZF AF PF set by the result; CF unchanged
neg: Replace the operand with its two's complement negation. | CF set unless the operand was 0; OF SF ZF AF PF set by the result
cmp: Subtract the source from the destination and set the flags, discarding the result. | ${ARITH}
and: Bitwise AND of the operands, stored in the destination. | ${LOGIC}
or: Bitwise OR of the operands, stored in the destination. | ${LOGIC}
xor: Bitwise exclusive OR of the operands, stored in the destination. xor eax, eax is the usual way to zero rax. | ${LOGIC}
not: Invert every bit of the operand. | none
test: Bitwise AND of the operands, setting the flags and discarding the result. | ${LOGIC}
shl: Shift left by the count (an immediate or cl), filling with zeros. | CF gets the last bit shifted out; SF ZF PF set by the result; OF defined for 1-bit shifts
shr: Logical shift right by the count (an immediate or cl), filling with zeros. | CF gets the last bit shifted out; SF ZF PF set by the result; OF defined for 1-bit shifts
sal: Shift left by the count; the same instruction as shl. | CF gets the last bit shifted out; SF ZF PF set by the result; OF defined for 1-bit shifts
sar: Arithmetic shift right by the count, filling with the sign bit. | CF gets the last bit shifted out; SF ZF PF set by the result; OF cleared for 1-bit shifts
rol: Rotate left by the count. | CF gets the bit rotated into bit 0; OF defined for 1-bit rotates
ror: Rotate right by the count. | CF gets the bit rotated into the top bit; OF defined for 1-bit rotates
rcl: Rotate left through the carry flag. | CF gets the bit rotated out; OF defined for 1-bit rotates
rcr: Rotate right through the carry flag. | CF gets the bit rotated out; OF defined for 1-bit rotates
shld: Shift the destination left, filling with bits from the source. | CF gets the last bit shifted out; SF ZF PF set by the result
shrd: Shift the destination right, filling with bits from the source. | CF gets the last bit shifted out; SF ZF PF set by the result
bt: Copy the selected bit of the first operand into CF. | CF gets the bit
bts: Copy the selected bit into CF, then set it. | CF gets the bit
btr: Copy the selected bit into CF, then clear it. | CF gets the bit
btc: Copy the selected bit into CF, then invert it. | CF gets the bit
bsf: Find the index of the lowest set bit. The destination is undefined when the source is 0. | ZF set if the source is 0
bsr: Find the index of the highest set bit. The destination is undefined when the source is 0. | ZF set if the source is 0
popcnt: Count the set bits of the source. | ZF set if the source is 0; others cleared
lzcnt: Count the leading zero bits of the source (operand size when it is 0). | CF set if the source is 0; ZF set if the result is 0
tzcnt: Count the trailing zero bits of the source (operand size when it is 0). | CF set if the source is 0; ZF set if the result is 0
andn: BMI1: dest = NOT src1 AND src2. | SF ZF set by the result; CF OF cleared
bextr: BMI1: extract a bit field from src1; src2 holds the start (bits 7:0) and length (bits 15:8). | ZF set by the result; CF OF cleared
blsi: BMI1: isolate the lowest set bit (src AND -src). | SF ZF set by the result; CF set if the source is not 0
blsmsk: BMI1: mask up to and including the lowest set bit (src XOR (src - 1)). | SF set by the result; CF set if the source is 0
blsr: BMI1: clear the lowest set bit (src AND (src - 1)). | SF ZF set by the result; CF set if the source is 0
bzhi: BMI2: clear the bits of src1 from the index in src2 upward. | SF ZF set by the result; CF set if the index is out of range
mulx: BMI2: unsigned multiply of rdx/edx by the source into two destinations (high, low), without touching the flags. | none
pdep: BMI2: deposit the low bits of src1 at the positions of the set bits of the mask src2. | none
pext: BMI2: gather the bits of src1 at the positions of the set bits of the mask src2 into the low bits. | none
rorx: BMI2: rotate right by an immediate, without touching the flags. | none
sarx: BMI2: arithmetic shift right by a register count, without touching the flags. | none
shlx: BMI2: shift left by a register count, without touching the flags. | none
shrx: BMI2: logical shift right by a register count, without touching the flags. | none
adcx: Unsigned add with carry that reads and writes only CF. | CF set by the result
adox: Unsigned add with carry that reads and writes only OF. | OF set by the result
crc32: Accumulate a CRC32-C checksum of the source into the destination. | none
cbw: Sign-extend al into ax. | none
cwde: Sign-extend ax into eax. | none
cdqe: Sign-extend eax into rax. | none
cwd: Sign-extend ax into dx:ax. | none
cdq: Sign-extend eax into edx:eax, as before a 32-bit idiv. | none
cqo: Sign-extend rax into rdx:rax, as before a 64-bit idiv. | none
jmp: Jump to the target unconditionally. | none
call: Push the address of the next instruction and jump to the target. Keep rsp 16-byte aligned before calling C functions. | none
ret: Pop the return address from the stack and jump to it. | none
leave: Restore the caller's frame: mov rsp, rbp then pop rbp. | none
enter: Create a stack frame: push rbp, mov rbp, rsp, then reserve the given number of bytes. | none
loop: Decrement rcx and jump if it is not zero. | none
loope: Decrement rcx and jump if it is not zero and ZF is set. | none
loopne: Decrement rcx and jump if it is not zero and ZF is clear. | none
loopz: Decrement rcx and jump if it is not zero and ZF is set. | none
loopnz: Decrement rcx and jump if it is not zero and ZF is clear. | none
jrcxz: Jump if rcx is zero. | none
jecxz: Jump if ecx is zero. | none
movsb: Copy a byte from [rsi] to [rdi] and advance both (by the direction flag). | none
movsw: Copy a word from [rsi] to [rdi] and advance both (by the direction flag). | none
movsq: Copy a quadword from [rsi] to [rdi] and advance both (by the direction flag). | none
cmpsb: Compare the bytes at [rsi] and [rdi] and advance both. | ${ARITH} (as cmp)
cmpsw: Compare the words at [rsi] and [rdi] and advance both. | ${ARITH} (as cmp)
cmpsq: Compare the quadwords at [rsi] and [rdi] and advance both. | ${ARITH} (as cmp)
scasb: Compare al with the byte at [rdi] and advance rdi. | ${ARITH} (as cmp)
scasw: Compare ax with the word at [rdi] and advance rdi. | ${ARITH} (as cmp)
scasd: Compare eax with the doubleword at [rdi] and advance rdi. | ${ARITH} (as cmp)
scasq: Compare rax with the quadword at [rdi] and advance rdi. | ${ARITH} (as cmp)
lodsb: Load the byte at [rsi] into al and advance rsi. | none
lodsw: Load the word at [rsi] into ax and advance rsi. | none
lodsd: Load the doubleword at [rsi] into eax and advance rsi. | none
lodsq: Load the quadword at [rsi] into rax and advance rsi. | none
stosb: Store al at [rdi] and advance rdi. | none
stosw: Store ax at [rdi] and advance rdi. | none
stosd: Store eax at [rdi] and advance rdi. | none
stosq: Store rax at [rdi] and advance rdi. | none
rep: Prefix: repeat the string instruction rcx times, decrementing rcx. | none
repe: Prefix: repeat the string comparison while equal and rcx is not zero. | none
repz: Prefix: repeat the string comparison while ZF is set and rcx is not zero. | none
repne: Prefix: repeat the string comparison while not equal and rcx is not zero. | none
repnz: Prefix: repeat the string comparison while ZF is clear and rcx is not zero. | none
lock: Prefix: make the following read-modify-write instruction atomic. | none
clc: Clear the carry flag. | CF cleared
stc: Set the carry flag. | CF set
cmc: Invert the carry flag. | CF inverted
cld: Clear the direction flag, so string instructions advance upward. | DF cleared
std: Set the direction flag, so string instructions advance downward. | DF set
cli: Clear the interrupt flag (privileged). | IF cleared
sti: Set the interrupt flag (privileged). | IF set
nop: Do nothing. | none
pause: Hint to the processor that this is a spin-wait loop. | none
hlt: Halt the processor (privileged). | none
int: Raise a software interrupt with the given vector. | none
int3: Raise a breakpoint trap. | none
syscall: Call the kernel: the system call number is in rax, arguments in rdi, rsi, rdx, r10, r8, r9; rcx and r11 are clobbered. | none
sysret: Return from a system call to user mode (privileged). | rflags loaded from r11
cpuid: Return processor identification and feature information for the leaf in eax (and ecx). | none
rdtsc: Read the time-stamp counter into edx:eax. | none
rdtscp: Read the time-stamp counter into edx:eax and the processor id into ecx. | none
rdrand: Load a hardware random number. | CF set if a value was available; others cleared
rdseed: Load a hardware random seed. | CF set if a value was available; others cleared
lfence: Order all earlier loads before any later instruction. | none
mfence: Order all earlier loads and stores before any later ones. | none
sfence: Order all earlier stores before any later stores. | none
prefetcht0: Hint to fetch the cache line into all cache levels. | none
prefetcht1: Hint to fetch the cache line into level 2 and above. | none
prefetcht2: Hint to fetch the cache line into level 3 and above. | none
prefetchnta: Hint to fetch the cache line, minimising cache pollution. | none
prefetchw: Hint to fetch the cache line in anticipation of a write. | none
clflush: Flush the cache line containing the address from every cache level. | none
clflushopt: Flush the cache line containing the address, with weaker ordering than clflush. | none
xlatb: Load the byte at [rbx + al] into al. | none
ud2: Raise an invalid opcode exception, on purpose. | none
endbr64: Mark a valid target of an indirect branch (CET); a nop otherwise. | none
emms: Empty the MMX state, so the x87 registers can be used again. | none
movd: Copy 32 bits between a general register or memory and an MMX/XMM register, zeroing the rest of the XMM register. | none
movq: Copy 64 bits between a general register or memory and an MMX/XMM register, zeroing the rest of the XMM register. | none
movnti: Store a general register to memory without polluting the caches. | none
ldmxcsr: Load the SSE control and status register from memory. | none
stmxcsr: Store the SSE control and status register to memory. | none
comiss: Compare the low single-precision values and set ZF, PF, CF as an unsigned comparison would (signals on any NaN). | ZF PF CF set by the comparison; OF SF AF cleared
comisd: Compare the low double-precision values and set ZF, PF, CF as an unsigned comparison would (signals on any NaN). | ZF PF CF set by the comparison; OF SF AF cleared
ucomiss: Compare the low single-precision values and set ZF, PF, CF as an unsigned comparison would (quiet on QNaN). PF is set if unordered. | ZF PF CF set by the comparison; OF SF AF cleared
ucomisd: Compare the low double-precision values and set ZF, PF, CF as an unsigned comparison would (quiet on QNaN). PF is set if unordered. | ZF PF CF set by the comparison; OF SF AF cleared
cvtsi2ss: Convert a signed integer to single precision in the low lane. | none
cvtsi2sd: Convert a signed integer to double precision in the low lane. | none
cvtss2si: Convert the low single-precision value to a signed integer, rounding by MXCSR. | none
cvtsd2si: Convert the low double-precision value to a signed integer, rounding by MXCSR. | none
cvttss2si: Convert the low single-precision value to a signed integer, truncating. | none
cvttsd2si: Convert the low double-precision value to a signed integer, truncating. | none
cvtss2sd: Convert the low single-precision value to double precision. | none
cvtsd2ss: Convert the low double-precision value to single precision. | none
cvtps2pd: Convert two packed single-precision values to double precision. | none
cvtpd2ps: Convert packed double-precision values to single precision. | none
cvtdq2ps: Convert packed signed doublewords to single precision. | none
cvtps2dq: Convert packed single-precision values to signed doublewords, rounding by MXCSR. | none
cvttps2dq: Convert packed single-precision values to signed doublewords, truncating. | none
cvtdq2pd: Convert two packed signed doublewords to double precision. | none
cvtpd2dq: Convert packed double-precision values to signed doublewords, rounding by MXCSR. | none
cvttpd2dq: Convert packed double-precision values to signed doublewords, truncating. | none
cvtph2ps: Convert packed half-precision values to single precision. | none
cvtps2ph: Convert packed single-precision values to half precision, rounding by the immediate. | none
movaps: Move aligned packed single-precision values (the address must be 16-byte aligned). | none
movups: Move unaligned packed single-precision values. | none
movapd: Move aligned packed double-precision values (the address must be 16-byte aligned). | none
movupd: Move unaligned packed double-precision values. | none
movss: Move a single-precision value; loading from memory zeroes the rest of the register. | none
movsd: With XMM operands: move a double-precision value; loading from memory zeroes the upper half. Without operands: copy a doubleword from [rsi] to [rdi]. | none
movhlps: Move the high two single-precision values of the source to the low half of the destination. | none
movlhps: Move the low two single-precision values of the source to the high half of the destination. | none
movhps: Move two single-precision values between memory and the high half of a register. | none
movlps: Move two single-precision values between memory and the low half of a register. | none
movhpd: Move a double-precision value between memory and the high half of a register. | none
movlpd: Move a double-precision value between memory and the low half of a register. | none
movmskps: Gather the sign bits of the packed single-precision values into a general register. | none
movmskpd: Gather the sign bits of the packed double-precision values into a general register. | none
movdqa: Move aligned packed integers (the address must be aligned to the register size). | none
movdqu: Move unaligned packed integers. | none
movntdq: Store packed integers to memory without polluting the caches. | none
movntps: Store packed single-precision values to memory without polluting the caches. | none
lddqu: Load unaligned packed integers, optimised for loads that cross a cache line. | none
movddup: Duplicate the low double-precision value into both halves. | none
movshdup: Duplicate the odd single-precision values. | none
movsldup: Duplicate the even single-precision values. | none
movdq2q: Move the low quadword of an XMM register to an MMX register. | none
movq2dq: Move an MMX register to the low quadword of an XMM register. | none
cmpsd: With XMM operands: compare the low double-precision values with the predicate in the immediate, giving a mask. Without operands: compare the doublewords at [rsi] and [rdi]. | none (string form: as cmp)
cmpss: Compare the low single-precision values with the predicate in the immediate, giving a mask. | none
cmpps: Compare packed single-precision values with the predicate in the immediate, giving masks. | none
cmppd: Compare packed double-precision values with the predicate in the immediate, giving masks. | none
ptest: Set ZF if (src AND dest) is all zeros, and CF if (src AND NOT dest) is all zeros. | ZF CF set by the test; others cleared
pmovmskb: Gather the sign bits of the packed bytes into a general register. | none
pshufb: Shuffle bytes: each byte of the source selects a byte of the destination (or zero, if its top bit is set). | none
pshufd: Shuffle doublewords by the 2-bit selectors in the immediate. | none
pshufhw: Shuffle the high four words by the selectors in the immediate. | none
pshuflw: Shuffle the low four words by the selectors in the immediate. | none
palignr: Concatenate the operands and extract a byte-aligned result shifted right by the immediate. | none
psadbw: Sum the absolute differences of packed unsigned bytes, per 8 bytes. | none
pmaddwd: Multiply packed signed words and add adjacent pairs into doublewords. | none
pmaddubsw: Multiply unsigned bytes by signed bytes and add adjacent pairs with signed saturation. | none
pmulhrsw: Multiply packed signed words, round and keep the high bits scaled. | none
pmuludq: Multiply the unsigned low doublewords of each quadword into 64-bit results. | none
pmuldq: Multiply the signed low doublewords of each quadword into 64-bit results. | none
phminposuw: Find the smallest unsigned word and its index. | none
mpsadbw: Compute sums of absolute differences of byte quadruplets at eight offsets. | none
pcmpestri: Compare explicit-length strings by the immediate's mode; the index goes into ecx. | CF ZF SF OF set by the comparison
pcmpestrm: Compare explicit-length strings by the immediate's mode; the mask goes into xmm0. | CF ZF SF OF set by the comparison
pcmpistri: Compare NUL-terminated strings by the immediate's mode; the index goes into ecx. | CF ZF SF OF set by the comparison
pcmpistrm: Compare NUL-terminated strings by the immediate's mode; the mask goes into xmm0. | CF ZF SF OF set by the comparison
pclmulqdq: Carry-less multiply of the quadwords selected by the immediate. | none
insertps: Insert a single-precision value and zero lanes, as selected by the immediate. | none
extractps: Extract the single-precision value selected by the immediate into a general register or memory. | none
aesenc: Perform one round of AES encryption. | none
aesenclast: Perform the last round of AES encryption. | none
aesdec: Perform one round of AES decryption. | none
aesdeclast: Perform the last round of AES decryption. | none
aesimc: Apply AES InvMixColumns to a round key. | none
aeskeygenassist: Help expand an AES key, with the round constant in the immediate. | none
sha1rnds4: Perform four rounds of SHA-1. | none
sha1nexte: Compute the SHA-1 state variable E after four rounds. | none
sha1msg1: First step of the SHA-1 message schedule. | none
sha1msg2: Second step of the SHA-1 message schedule. | none
sha256rnds2: Perform two rounds of SHA-256. | none
sha256msg1: First step of the SHA-256 message schedule. | none
sha256msg2: Second step of the SHA-256 message schedule. | none
vzeroupper: Zero the upper 128 bits of every YMM register; use it before calling SSE code. | none
vzeroall: Zero every YMM register. | none
vperm2f128: Select 128-bit halves from two sources, as given by the immediate. | none
vperm2i128: Select 128-bit halves from two sources, as given by the immediate. | none
vpermd: Permute doublewords across the whole register by the indices in the first source. | none
vpermq: Permute quadwords across the whole register by the immediate. | none
vpermps: Permute single-precision values across the whole register by the indices in the first source. | none
vpermilps: Permute single-precision values within each 128-bit lane. | none
vpermilpd: Permute double-precision values within each 128-bit lane. | none
vbroadcastss: Copy one single-precision value to every lane. | none
vbroadcastsd: Copy one double-precision value to every lane. | none
vbroadcastf128: Copy 128 bits of floating-point data to both halves. | none
vpbroadcastb: Copy one byte to every lane. | none
vpbroadcastw: Copy one word to every lane. | none
vpbroadcastd: Copy one doubleword to every lane. | none
vpbroadcastq: Copy one quadword to every lane. | none
vextractf128: Extract the 128-bit half selected by the immediate. | none
vextracti128: Extract the 128-bit half selected by the immediate. | none
vinsertf128: Insert 128 bits into the half selected by the immediate. | none
vinserti128: Insert 128 bits into the half selected by the immediate. | none
vpblendd: Blend doublewords from two sources by the bits of the immediate. | none
vpsllvd: Shift each doubleword left by its own count. | none
vpsllvq: Shift each quadword left by its own count. | none
vpsrlvd: Shift each doubleword right (logical) by its own count. | none
vpsrlvq: Shift each quadword right (logical) by its own count. | none
vpgatherdd: Gather doublewords from memory at doubleword indices, under a mask. | none
vpgatherqq: Gather quadwords from memory at quadword indices, under a mask. | none
vgatherdps: Gather single-precision values from memory at doubleword indices, under a mask. | none
vgatherdpd: Gather double-precision values from memory at doubleword indices, under a mask. | none
vpcompressd: Store the doublewords selected by a mask contiguously. | none
vpexpandd: Load contiguous doublewords into the lanes selected by a mask. | none
vpternlogd: Apply any three-input bitwise function (the immediate is its truth table) to doublewords. | none
vpternlogq: Apply any three-input bitwise function (the immediate is its truth table) to quadwords. | none
vptestmb: Set a mask bit for each byte where (src1 AND src2) is not zero. | none
vptestmd: Set a mask bit for each doubleword where (src1 AND src2) is not zero. | none
vptestnmb: Set a mask bit for each byte where (src1 AND src2) is zero. | none
vpconflictd: Detect, for each doubleword, which earlier lanes hold the same value. | none
vplzcntd: Count the leading zeros of each doubleword. | none
vpopcntd: Count the set bits of each doubleword. | none
vpopcntb: Count the set bits of each byte. | none
`

export const X87 = `
fld: Push a floating-point value onto the x87 stack. | none
fst: Store st0 without popping. | none
fstp: Store st0 and pop the stack. | none
fild: Convert an integer to floating point and push it. | none
fist: Convert st0 to an integer and store it, without popping. | none
fistp: Convert st0 to an integer, store it and pop. | none
fisttp: Truncate st0 to an integer, store it and pop. | none
fxch: Exchange st0 with another stack register. | none
fldz: Push +0.0. | none
fld1: Push +1.0. | none
fldpi: Push π. | none
fldl2e: Push log2(e). | none
fldln2: Push ln(2). | none
fadd: Add floating-point values. | none
faddp: Add st0 to st(i) and pop. | none
fsub: Subtract floating-point values. | none
fsubp: Subtract st0 from st(i) and pop. | none
fsubr: Reverse subtract floating-point values. | none
fsubrp: Subtract st(i) from st0, store in st(i) and pop. | none
fmul: Multiply floating-point values. | none
fmulp: Multiply st(i) by st0 and pop. | none
fdiv: Divide floating-point values. | none
fdivp: Divide st(i) by st0 and pop. | none
fdivr: Reverse divide floating-point values. | none
fdivrp: Divide st0 by st(i), store in st(i) and pop. | none
fabs: Replace st0 with its absolute value. | none
fchs: Change the sign of st0. | none
fsqrt: Replace st0 with its square root. | none
fsin: Replace st0 with its sine. | none
fcos: Replace st0 with its cosine. | none
fsincos: Replace st0 with its sine and push its cosine. | none
fptan: Replace st0 with its tangent and push 1.0. | none
fpatan: Replace st1 with arctan(st1 / st0) and pop. | none
fprem: Partial remainder of st0 / st1. | none
frndint: Round st0 to an integer by the rounding mode. | none
fscale: Scale st0 by 2 to the power of st1. | none
fcom: Compare st0 with the operand, setting the x87 condition codes. | none
fcomp: Compare st0 with the operand and pop. | none
fcompp: Compare st0 with st1 and pop twice. | none
fcomi: Compare st0 with st(i), setting ZF, PF and CF directly. | ZF PF CF set by the comparison
fcomip: Compare st0 with st(i), setting ZF, PF and CF, then pop. | ZF PF CF set by the comparison
fucomi: Unordered compare of st0 with st(i), setting ZF, PF and CF. | ZF PF CF set by the comparison
fucomip: Unordered compare of st0 with st(i), setting ZF, PF and CF, then pop. | ZF PF CF set by the comparison
ftst: Compare st0 with 0.0. | none
fxam: Classify the value in st0. | none
finit: Initialise the x87 unit, after checking for pending exceptions. | none
fninit: Initialise the x87 unit, without checking for pending exceptions. | none
fldcw: Load the x87 control word. | none
fstcw: Store the x87 control word. | none
fnstcw: Store the x87 control word without checking for exceptions. | none
fstsw: Store the x87 status word. | none
fnstsw: Store the x87 status word without checking for exceptions. | none
fwait: Wait for pending x87 exceptions. | none
`

const CONDITIONS = {
  o: "overflow (OF=1)", no: "not overflow (OF=0)",
  b: "below, unsigned < (CF=1)", nb: "not below, unsigned >= (CF=0)",
  c: "carry (CF=1)", nc: "not carry (CF=0)",
  ae: "above or equal, unsigned >= (CF=0)", nae: "not above or equal, unsigned < (CF=1)",
  z: "zero (ZF=1)", nz: "not zero (ZF=0)",
  e: "equal (ZF=1)", ne: "not equal (ZF=0)",
  be: "below or equal, unsigned <= (CF=1 or ZF=1)", nbe: "not below or equal, unsigned > (CF=0 and ZF=0)",
  a: "above, unsigned > (CF=0 and ZF=0)", na: "not above, unsigned <= (CF=1 or ZF=1)",
  s: "sign (SF=1)", ns: "not sign (SF=0)",
  p: "parity even (PF=1)", np: "parity odd (PF=0)",
  pe: "parity even (PF=1)", po: "parity odd (PF=0)",
  l: "less, signed < (SF≠OF)", nl: "not less, signed >= (SF=OF)",
  ge: "greater or equal, signed >= (SF=OF)", nge: "not greater or equal, signed < (SF≠OF)",
  le: "less or equal, signed <= (ZF=1 or SF≠OF)", nle: "not less or equal, signed > (ZF=0 and SF=OF)",
  g: "greater, signed > (ZF=0 and SF=OF)", ng: "not greater, signed <= (ZF=1 or SF≠OF)"
}

export function conditional() {
  const out = {}
  for (const [cc, meaning] of Object.entries(CONDITIONS)) {
    out["j" + cc] = [`Jump if ${meaning}.`, "none (reads the flags)"]
    out["set" + cc] = [`Set the byte operand to 1 if ${meaning}, otherwise to 0.`, "none (reads the flags)"]
    out["cmov" + cc] = [`Move the source into the destination if ${meaning}.`, "none (reads the flags)"]
  }
  return out
}

// Floating-point operations, for the `…ps/pd/ss/sd` families.
const FP_OPS = {
  add: "Add", sub: "Subtract", mul: "Multiply", div: "Divide",
  sqrt: "Square root of", max: "Maximum of", min: "Minimum of",
  rcp: "Approximate reciprocal of", rsqrt: "Approximate reciprocal square root of",
  and: "Bitwise AND of", andn: "Bitwise AND NOT of", or: "Bitwise OR of", xor: "Bitwise XOR of",
  addsub: "Alternately subtract and add", hadd: "Add horizontally adjacent pairs of", hsub: "Subtract horizontally adjacent pairs of",
  dp: "Dot product (masked by the immediate) of", shuf: "Shuffle, by the immediate,",
  unpckl: "Interleave the low halves of", unpckh: "Interleave the high halves of",
  blend: "Blend, by the bits of the immediate,", blendv: "Blend, by the sign bits of a mask register,",
  round: "Round, by the mode in the immediate,", cmp: "Compare, by the predicate,",
  cmpeq: "Compare for equal", cmplt: "Compare for less than", cmple: "Compare for less or equal",
  cmpneq: "Compare for not equal", cmpnlt: "Compare for not less than", cmpnle: "Compare for not less or equal"
}
const FP_KIND = {
  ps: "packed single-precision values", pd: "packed double-precision values",
  ss: "the low single-precision values (scalar)", sd: "the low double-precision values (scalar)"
}

// Packed integer operations, for the `p…b/w/d/q` families.
const INT_OPS = {
  add: "Add", sub: "Subtract", adds: "Add with signed saturation", subs: "Subtract with signed saturation",
  addus: "Add with unsigned saturation", subus: "Subtract with unsigned saturation",
  mull: "Multiply, keeping the low half,", mulh: "Multiply signed, keeping the high half,",
  mulhu: "Multiply unsigned, keeping the high half,",
  sll: "Shift left (logical)", srl: "Shift right (logical)", sra: "Shift right (arithmetic)",
  cmpeq: "Compare for equality (all ones where equal)", cmpgt: "Compare signed greater than (all ones where greater)",
  maxs: "Signed maximum of", maxu: "Unsigned maximum of", mins: "Signed minimum of", minu: "Unsigned minimum of",
  abs: "Absolute value of", sign: "Negate, keep or zero by the sign of the source,", avg: "Rounded unsigned average of",
  hadd: "Add horizontally adjacent", hsub: "Subtract horizontally adjacent", hadds: "Add horizontally adjacent (saturating)", hsubs: "Subtract horizontally adjacent (saturating)",
  extr: "Extract the lane selected by the immediate from", insr: "Insert into the lane selected by the immediate",
  broadcast: "Broadcast",
  cmp: "Compare, by the predicate in the immediate, signed", cmpu: "Compare, by the predicate in the immediate, unsigned",
  and: "Bitwise AND of", andn: "Bitwise AND NOT of", or: "Bitwise OR of", xor: "Bitwise XOR of"
}
const INT_KIND = {b: "packed bytes", w: "packed words", d: "packed doublewords", q: "packed quadwords",
  dq: "the whole register (in bytes)", sb: "packed signed bytes", sw: "packed signed words", usb: "packed unsigned bytes", usw: "packed unsigned words"}

const PACK = {
  packsswb: "Pack signed words into bytes with signed saturation.",
  packssdw: "Pack signed doublewords into words with signed saturation.",
  packuswb: "Pack signed words into bytes with unsigned saturation.",
  packusdw: "Pack signed doublewords into words with unsigned saturation."
}
const WIDTH = {b: "bytes", w: "words", d: "doublewords", q: "quadwords"}

/** A description for an SSE/AVX mnemonic built from parts, or undefined. */
export function describeVector(name, known) {
  if (name.startsWith("v") && name.length > 2) {
    const base = name.slice(1)
    const inner = known[base] ? known[base][0] : describeVector(base, known)
    if (inner) return `AVX: ${inner.charAt(0).toLowerCase() + inner.slice(1)} Three operands; the first source is not overwritten.`
  }
  let m = /^(.*?)(ps|pd|ss|sd)$/.exec(name)
  if (m && FP_OPS[m[1]]) return `${FP_OPS[m[1]]} ${FP_KIND[m[2]]}.`
  if (PACK[name]) return PACK[name]
  m = /^punpck([lh])(bw|wd|dq|qdq)$/.exec(name)
  if (m) return `Interleave the ${m[1] == "l" ? "low" : "high"} ${WIDTH[m[2][0]] ?? "quadwords"} of the two operands.`
  m = /^pmov([sz])x([bwd])([wdq])$/.exec(name)
  if (m) return `${m[1] == "s" ? "Sign" : "Zero"}-extend packed ${WIDTH[m[2]]} to ${WIDTH[m[3]]}.`
  m = /^p(blendv?)(b|w)$/.exec(name)
  if (m) return `Blend packed ${WIDTH[m[2]]}, by ${m[1] == "blendv" ? "the sign bits of a mask register" : "the bits of the immediate"}.`
  m = /^p(slldq|srldq)$/.exec(name)
  if (m) return `Shift the whole register ${m[1] == "slldq" ? "left" : "right"} by the number of bytes in the immediate.`
  if (name.startsWith("p")) {
    // The longest operation that leaves a known lane width: `paddusb` is
    // `addus` + `b`, not `add` + `usb`.
    for (let end = name.length - 1; end > 1; end--) {
      const op = name.slice(1, end), kind = name.slice(end)
      if (INT_OPS[op] && INT_KIND[kind]) return `${INT_OPS[op]} ${INT_KIND[kind]}.`
    }
  }
  m = /^p(and|andn|or|xor)([dq])?$/.exec(name)
  if (m) return `${INT_OPS[m[1]]} the packed integers.`
  m = /^vf(n?)m(add|sub)(132|213|231)(ps|pd|ss|sd)$/.exec(name)
  if (m) {
    const [a, b, c] = m[3].split("").map((d) => ["dest", "src2", "src3"][+d - 1])
    return `Fused multiply-${m[2]}${m[1] ? " (negated product)" : ""} of ${FP_KIND[m[4]]}: dest = ${m[1] ? "-" : ""}(${a} × ${b}) ${m[2] == "add" ? "+" : "−"} ${c}, rounded once.`
  }
  m = /^vmovdq([au])(8|16|32|64)$/.exec(name)
  if (m) return `Move ${m[1] == "a" ? "aligned" : "unaligned"} packed integers, masked per ${m[2]}-bit lane.`
  m = /^k(mov|and|or|xor|not|ortest|test|shiftl|shiftr)([bwdq])$/.exec(name)
  if (m) {
    const ops = {mov: "Move", and: "Bitwise AND of", or: "Bitwise OR of", xor: "Bitwise XOR of", not: "Bitwise NOT of",
      ortest: "OR, setting ZF if all zeros and CF if all ones,", test: "Test, setting ZF and CF,",
      shiftl: "Shift left", shiftr: "Shift right"}
    return `AVX-512: ${ops[m[1]]} ${({b: 8, w: 16, d: 32, q: 64})[m[2]]}-bit mask registers.`
  }
  return undefined
}
