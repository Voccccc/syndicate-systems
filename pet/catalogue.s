; Syndicate Systems native PET catalogue. ca65, NMOS 6502.
; The BASIC line is 10 SYS1037. The browser enters the same code at $040d.
.setcpu "6502"
.segment "LOADADDR"
.word $0401

.segment "CODE"
    .word basic_end, 10
    .byte $9e, "1037", 0
basic_end:
    .word 0

SCREEN    = $8000
CHARSET   = $e84c
GETIN     = $ffe4
BRIDGE    = $9000
LINK      = BRIDGE + 4
HIT_ROWS  = BRIDGE + $10
data_ptr  = $fb
dest_ptr  = $fd
FOOTER    = SCREEN + 23 * 40 + 2

entry:
    .assert entry = $040d, lderror, "Update the SYS stub and browser boot vector"
    cld
    lda #0
    sta has_bridge
    lda #SCENE_BOOT
    sta scene
    lda BRIDGE
    cmp #'S'
    bne hardware
    lda BRIDGE+1
    cmp #'3'
    bne hardware
    lda BRIDGE+2
    cmp #'2'
    bne hardware
    lda BRIDGE+3
    cmp #'G'
    bne hardware
    inc has_bridge
    jmp show_scene
hardware:
    ; Choose uppercase/graphics while retaining the VIA control bits.
    lda CHARSET
    and #$fd
    sta CHARSET

show_scene:
    jsr draw_scene
wait_key:
    jsr GETIN
    cmp #0
    beq wait_key
    ; PET keyboards and paste tools can emit either PETSCII letter range.
    cmp #$c1
    bcc :+
    cmp #$db
    bcs :+
    and #$7f
:
    cmp #$91                  ; PET cursor up
    beq cursor_up
    cmp #$11                  ; PET cursor down
    beq cursor_down
    cmp #'H'
    beq go_home
    cmp #$14                  ; Delete doubles as Back
    bne :+
    lda #'B'
:
    cmp #$9d
    bne :+
    lda #'P'
:
    cmp #$1d
    bne :+
    lda #'N'
:
    cmp #$0d
    beq select_current
    sta key
    jsr action_pointer
    ldy #0
find_key:
    lda (data_ptr),y
    beq wait_key
    cmp key
    beq activate
    iny
    iny
    iny
    iny
    bne find_key
    jmp wait_key

go_home:
    lda #0
    sta scene
    jmp show_scene

cursor_up:
    lda selection
    beq wait_key
    jsr toggle_cursor
    dec selection
    jsr toggle_cursor
    jmp wait_key

cursor_down:
    ldx selection
    inx
    cpx selectable
    bcs wait_key
    jsr toggle_cursor
    inc selection
    jsr toggle_cursor
    jmp wait_key

select_current:
    lda selectable
    beq wait_key
    jsr action_pointer
    lda selection
    asl
    asl
    tay
activate:
    iny
    lda (data_ptr),y
    tax
    iny
    lda (data_ptr),y
    cpx #0
    bne open_archive
    sta scene
    jmp show_scene

open_archive:
    ldx has_bridge
    beq offline
    sta LINK
    lda #<sent
    ldx #>sent
    bne print_status          ; messages are in nonzero RAM pages
offline:
    lda #<unavailable
    ldx #>unavailable
print_status:
    sta data_ptr
    stx data_ptr+1
    ldy #35
:
    lda (data_ptr),y
    sta FOOTER,y
    dey
    bpl :-
    jmp wait_key

action_pointer:
    ldx scene
    lda actions_lo,x
    sta data_ptr
    lda actions_hi,x
    sta data_ptr+1
    rts

draw_scene:
    lda #' '
    ldx #0
:
    sta SCREEN,x
    sta SCREEN+$100,x
    sta SCREEN+$200,x
    inx
    bne :-
:
    sta SCREEN+$300,x
    inx
    cpx #232
    bcc :-
    ldx scene
    lda scenes_lo,x
    sta data_ptr
    lda scenes_hi,x
    sta data_ptr+1
read_row:
    ldy #0
    lda (data_ptr),y
    beq setup_actions
    sta row_length
    iny
    lda (data_ptr),y
    sta dest_ptr
    iny
    lda (data_ptr),y
    clc
    adc #>SCREEN
    sta dest_ptr+1
    ; Advance past the record header before copying the glyphs.
    lda #3
    jsr advance_data
    ldy #0
:
    lda (data_ptr),y
    sta (dest_ptr),y
    iny
    cpy row_length
    bcc :-
    tya
    jsr advance_data
    jmp read_row

setup_actions:
    lda #0
    sta selection
    sta selectable
    ldx has_bridge
    beq :++
    ldx #24
:
    sta HIT_ROWS,x
    dex
    bpl :-
:
    jsr action_pointer
    ldy #0
next_action:
    lda (data_ptr),y
    beq toggle_cursor
    sta key
    iny
    iny
    iny
    lda (data_ptr),y
    bmi toggle_cursor         ; hidden shortcuts follow all selectable entries
    tax
    lda has_bridge
    beq :+
    lda key
    sta HIT_ROWS,x
:
    txa
    ldx selectable
    sta action_rows,x
    inc selectable
    iny
    bne next_action

toggle_cursor:
    lda selectable
    beq cursor_done
    ldx selection
    ldy action_rows,x
    jsr row_address
    ldy #37
invert_row:
    lda (dest_ptr),y
    eor #$80
    sta (dest_ptr),y
    dey
    bpl invert_row
    ldy action_rows,x
    cpy #23
    beq cursor_done
    dey
    jsr row_address
    lda #121
    jsr toggle_edge
    ldy action_rows,x
    cpy #21
    beq cursor_done
    iny
    jsr row_address
    lda #119
toggle_edge:
    ldy #37
    cmp (dest_ptr),y
    bne fill_edge
    lda #' '
fill_edge:
    sta (dest_ptr),y
    dey
    bpl fill_edge
cursor_done:
    rts

row_address:
    lda row_lo,y
    sta dest_ptr
    lda row_hi,y
    sta dest_ptr+1
    rts

advance_data:
    clc
    adc data_ptr
    sta data_ptr
    bcc :+
    inc data_ptr+1
:
    rts

row_lo:
    .repeat 25, row
    .byte <(SCREEN + row * 40 + 1)
    .endrepeat
row_hi:
    .repeat 25, row
    .byte >(SCREEN + row * 40 + 1)
    .endrepeat

; Assemble uppercase screen codes, rather than PETSCII output codes.
.macro screen_text message
    .repeat .strlen(message), i
        .if .strat(message, i) >= $41 .and .strat(message, i) <= $5a
        .byte .strat(message, i) - $40
        .else
        .byte .strat(message, i)
        .endif
    .endrepeat
    .res 36 - .strlen(message), $20
.endmacro
sent:
    screen_text "ARCHIVE LINK SENT    B BACK"
unavailable:
    screen_text "WEB LINK OFFLINE    B BACK"
scene:       .byte 0
selection:   .byte 0
selectable:  .byte 0
has_bridge:  .byte 0
row_length:  .byte 0
key:         .byte 0
action_rows: .res 25, 0

.include "scenes.inc"
