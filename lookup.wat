;; Standalone decoder. Table at byte 0. Input must be 0..255.
;; Two results: lower offset, weight in units of 1/256.
(module
  (memory (export "memory") 1)
  (func (export "locate") (param $x i32) (result i32 i32)
    (local $entry i32) (local $tag i32)
    (local.set $entry (i32.load (i32.and (local.get $x) (i32.const 252))))
    (local.set $tag (i32.and (local.get $entry) (i32.const 7)))
    (i32.shr_u (local.get $entry) (i32.const 3))
    (i32.shl
      (i32.and (local.get $x)
        (i32.or (i32.shl (local.get $tag) (i32.const 2)) (i32.const 3)))
      (i32.sub (i32.const 6) (i32.popcnt (local.get $tag)))))
  ;; Alternative: overwrite memory with the compact table before calling.
  (func (export "locate8") (param $x i32) (result i32 i32)
    (local $entry i32) (local $s i32)
    (local.set $entry (i32.load8_u (i32.shr_u (local.get $x) (i32.const 2))))
    (local.set $s (i32.and (local.get $entry) (i32.const 3)))
    (i32.shr_u (local.get $entry) (i32.const 2))
    (i32.shl
      (i32.and (local.get $x)
        (i32.sub (i32.shl (i32.const 4) (local.get $s)) (i32.const 1)))
      (i32.sub (i32.const 6) (local.get $s)))))
