; Original S32 GE browser firmware. It accepts the two commands needed to
; load the bundled virtual disk and enter the PRG's BASIC SYS stub target.
.setcpu "6502"
.segment "CODE"

SCREEN = $8000
GETIN  = $ffe4
DISK   = $9009
COUNT  = $fb
INPUT  = $0200
LOAD_LINE = SCREEN + 8 * 40 + 2
RUN_LINE  = SCREEN + 13 * 40 + 2
STAGE = $fc
PTR = $fd

reset:
    cld
    ldx #0
    lda #$20
clear:
    sta SCREEN,x
    sta SCREEN+$100,x
    sta SCREEN+$200,x
    sta SCREEN+$300,x
    inx
    bne clear
    ldx #header_end-header-1
:
    lda header,x
    sta SCREEN+2*40+2,x
    dex
    bpl :-
    ldx #ready_end-ready-1
:
    lda ready,x
    sta SCREEN+6*40+2,x
    dex
    bpl :-
    lda #<LOAD_LINE
    ldx #>LOAD_LINE
    jsr reset_line
    lda #0
    sta STAGE                ; waiting for LOAD

read_key:
    jsr GETIN
    cmp #0
    beq read_key
    cmp #$0d
    beq submit
    cmp #$20
    bcc read_key
    ldy COUNT
    cpy #35
    bcs read_key
    sta INPUT,y
    cmp #'A'
    bcc :+
    cmp #'Z'+1
    bcs :+
    and #$1f
:
    sta (PTR),y
    inc COUNT
    jmp read_key

submit:
    lda STAGE
    bne submit_run
    lda COUNT
    cmp #load_end-load_text
    bne retry
    ldx #load_end-load_text-1
:
    lda INPUT,x
    cmp load_text,x
    bne retry
    dex
    bpl :-
    lda #1
    sta DISK
    lda DISK
    beq retry
    ldx #loaded_end-loaded-1
:
    lda loaded,x
    sta SCREEN+10*40+2,x
    dex
    bpl :-
    inc STAGE
    lda #<RUN_LINE
    ldx #>RUN_LINE
    jsr reset_line
    jmp read_key

submit_run:
    lda COUNT
    cmp #3
    bne retry
    lda INPUT
    cmp #'R'
    bne retry
    lda INPUT+1
    cmp #'U'
    bne retry
    lda INPUT+2
    cmp #'N'
    bne retry
    jmp $040d

retry:
    lda PTR
    ldx PTR+1
    jsr reset_line
    jmp read_key

reset_line:
    sta PTR
    stx PTR+1
    ldy #34
    lda #$20
:
    sta (PTR),y
    dey
    bpl :-
    lda #0
    sta COUNT
    rts

load_text:
    .byte "LOAD ", $22, "SYNDICATE", $22, ",8"
load_end:

; The remaining strings go directly to screen RAM.
.repeat 26, letter
    .charmap $41 + letter, $01 + letter
.endrepeat
header:
    .byte "SYNDICATE SYSTEMS / S32 GE"
header_end:
ready:
    .byte "READY."
ready_end:
loaded:
    .byte "LOADING COMPLETE"
loaded_end:
