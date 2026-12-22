# Prompt ภาพการ์ดในกองจั่วสำหรับ Gemini — สไตล์หนังเงาจีน (皮影戏) สี่เหลี่ยมจัตุรัส 1:1

แบบที่สอง: ภาพแต่ละใบทำเป็นแบบหนังเงาจีน ทุกอย่างเป็นชิ้นหนังสัตว์ฟอกย้อมสีโปร่งแสง ฉลุลายละเอียด มีหมุดตามข้อต่อ (ไม่มีไม้เชิด) แนบกับจอกระดาษที่มีตะเกียงส่องจากด้านหลังจนสีเรือง **ไม่มีคน** เหมือนแบบแรก เป็นภาพสิ่งของ อาวุธ และเอฟเฟกต์ ไม่มีสัตว์ ยกเว้นการ์ดม้าที่เป็นม้าหนังเงาตัวเดียว ไม่มีคนขี่

วิธีใช้: คัดลอก prompt ทีละกล่องไปวางใน Gemini ตั้งสัดส่วน 1:1 แล้ว push ไว้ที่ `public/art/cards-shadow/` ตามชื่อไฟล์ (ผมทำปุ่มสลับเทียบกับแบบแฟนตาซีให้ได้) หรือ `public/art/cards/` ถ้าจะใช้แทนแบบเดิมเลย

**ถ้าผลไม่ตรง สั่งแก้ต่อจากรูปเดิม:**
- มีไม้เชิดหรือเส้นติดมา: `Remove all the control rods, sticks and wires, keep everything else the same.`
- มีคนหรือหุ่นคนติดมา: `Remove all people and puppet figures, keep only the objects.`
- ออกมาเป็นภาพ 3 มิติ: `Make it flat traditional Chinese leather shadow-puppet cut-outs, backlit on a paper screen.`
- มีตัวหนังสือติดมา: `Remove all text, letters and Chinese characters.`
- ไม่ต้องใส่กรอบในรูป เกมจะใส่กรอบ ดอก เลข และชื่อการ์ดให้เอง

# การ์ดพื้นฐาน

## 1. โจมตี → `strike.jpg`

```
Original card illustration for a card game inspired by the Chinese Three Kingdoms era. Card: "Attack".
Subject: a single curved sword slashing diagonally, a sweeping cut-out arc of motion trailing the blade.
Style: traditional Chinese shadow puppet theatre (皮影戏). Everything is a flat cut-out shadow-puppet prop made of translucent dyed leather, with intricate punched lace-like patterns and visible rivets at the joints. Colors are rich but translucent: deep red, black, indigo, jade green and amber, glowing because a warm lantern lights them from behind. The props are pressed against a softly glowing parchment-white paper screen with a warm amber vignette, slight paper texture and a faint soft shadow edge.
Square image, aspect ratio 1:1, the subject large and filling the image, centered.
No control rods, no sticks, no wires or strings attached to anything. No people, no puppet figures, no faces, no hands, no human shapes. No animals or creatures of any kind. No photographs, no 3D rendering: only flat leather shadow-puppet props. No text, no letters, no Chinese characters, no logos, no frame, no border, no watermark.
```

## 2. ตั้งรับ → `guard.jpg`

```
Original card illustration for a card game inspired by the Chinese Three Kingdoms era. Card: "Guard".
Subject: a large round shield standing upright, broken arrows bouncing off its face.
Style: traditional Chinese shadow puppet theatre (皮影戏). Everything is a flat cut-out shadow-puppet prop made of translucent dyed leather, with intricate punched lace-like patterns and visible rivets at the joints. Colors are rich but translucent: deep red, black, indigo, jade green and amber, glowing because a warm lantern lights them from behind. The props are pressed against a softly glowing parchment-white paper screen with a warm amber vignette, slight paper texture and a faint soft shadow edge.
Square image, aspect ratio 1:1, the subject large and filling the image, centered.
No control rods, no sticks, no wires or strings attached to anything. No people, no puppet figures, no faces, no hands, no human shapes. No animals or creatures of any kind. No photographs, no 3D rendering: only flat leather shadow-puppet props. No text, no letters, no Chinese characters, no logos, no frame, no border, no watermark.
```

## 3. ยาวิเศษ → `elixir.jpg`

```
Original card illustration for a card game inspired by the Chinese Three Kingdoms era. Card: "Elixir".
Subject: a medicine gourd tied with a ribbon, curls of healing mist and a few herb leaves rising from its mouth.
Style: traditional Chinese shadow puppet theatre (皮影戏). Everything is a flat cut-out shadow-puppet prop made of translucent dyed leather, with intricate punched lace-like patterns and visible rivets at the joints. Colors are rich but translucent: deep red, black, indigo, jade green and amber, glowing because a warm lantern lights them from behind. The props are pressed against a softly glowing parchment-white paper screen with a warm amber vignette, slight paper texture and a faint soft shadow edge.
Square image, aspect ratio 1:1, the subject large and filling the image, centered.
No control rods, no sticks, no wires or strings attached to anything. No people, no puppet figures, no faces, no hands, no human shapes. No animals or creatures of any kind. No photographs, no 3D rendering: only flat leather shadow-puppet props. No text, no letters, no Chinese characters, no logos, no frame, no border, no watermark.
```

## 4. ยาพิษ → `poison.jpg`

```
Original card illustration for a card game inspired by the Chinese Three Kingdoms era. Card: "Poison".
Subject: a small poison bottle tipping over a sword blade, wisps of dark smoke rising from the drops.
Style: traditional Chinese shadow puppet theatre (皮影戏). Everything is a flat cut-out shadow-puppet prop made of translucent dyed leather, with intricate punched lace-like patterns and visible rivets at the joints. Colors are rich but translucent: deep red, black, indigo, jade green and amber, glowing because a warm lantern lights them from behind. The props are pressed against a softly glowing parchment-white paper screen with a warm amber vignette, slight paper texture and a faint soft shadow edge.
Square image, aspect ratio 1:1, the subject large and filling the image, centered.
No control rods, no sticks, no wires or strings attached to anything. No people, no puppet figures, no faces, no hands, no human shapes. No animals or creatures of any kind. No photographs, no 3D rendering: only flat leather shadow-puppet props. No text, no letters, no Chinese characters, no logos, no frame, no border, no watermark.
```

# การ์ดกลยุทธ์

## 5. เผาเสบียง → `sabotage.jpg`

```
Original card illustration for a card game inspired by the Chinese Three Kingdoms era. Card: "Burn Supplies".
Subject: a cart loaded with grain sacks catching fire, stylized cut-out flames and a torch lying beside it.
Style: traditional Chinese shadow puppet theatre (皮影戏). Everything is a flat cut-out shadow-puppet prop made of translucent dyed leather, with intricate punched lace-like patterns and visible rivets at the joints. Colors are rich but translucent: deep red, black, indigo, jade green and amber, glowing because a warm lantern lights them from behind. The props are pressed against a softly glowing parchment-white paper screen with a warm amber vignette, slight paper texture and a faint soft shadow edge.
Square image, aspect ratio 1:1, the subject large and filling the image, centered.
No control rods, no sticks, no wires or strings attached to anything. No people, no puppet figures, no faces, no hands, no human shapes. No animals or creatures of any kind. No photographs, no 3D rendering: only flat leather shadow-puppet props. No text, no letters, no Chinese characters, no logos, no frame, no border, no watermark.
```

## 6. ปล้นค่าย → `raid.jpg`

```
Original card illustration for a card game inspired by the Chinese Three Kingdoms era. Card: "Raid".
Subject: an army tent with its flap torn open, a cloth bundle of loot and scattered coins spilling out.
Style: traditional Chinese shadow puppet theatre (皮影戏). Everything is a flat cut-out shadow-puppet prop made of translucent dyed leather, with intricate punched lace-like patterns and visible rivets at the joints. Colors are rich but translucent: deep red, black, indigo, jade green and amber, glowing because a warm lantern lights them from behind. The props are pressed against a softly glowing parchment-white paper screen with a warm amber vignette, slight paper texture and a faint soft shadow edge.
Square image, aspect ratio 1:1, the subject large and filling the image, centered.
No control rods, no sticks, no wires or strings attached to anything. No people, no puppet figures, no faces, no hands, no human shapes. No animals or creatures of any kind. No photographs, no 3D rendering: only flat leather shadow-puppet props. No text, no letters, no Chinese characters, no logos, no frame, no border, no watermark.
```

## 7. ท้าประลอง → `duel.jpg`

```
Original card illustration for a card game inspired by the Chinese Three Kingdoms era. Card: "Duel".
Subject: a spear and a halberd crossed in mid-clash, sparks between them.
Style: traditional Chinese shadow puppet theatre (皮影戏). Everything is a flat cut-out shadow-puppet prop made of translucent dyed leather, with intricate punched lace-like patterns and visible rivets at the joints. Colors are rich but translucent: deep red, black, indigo, jade green and amber, glowing because a warm lantern lights them from behind. The props are pressed against a softly glowing parchment-white paper screen with a warm amber vignette, slight paper texture and a faint soft shadow edge.
Square image, aspect ratio 1:1, the subject large and filling the image, centered.
No control rods, no sticks, no wires or strings attached to anything. No people, no puppet figures, no faces, no hands, no human shapes. No animals or creatures of any kind. No photographs, no 3D rendering: only flat leather shadow-puppet props. No text, no letters, no Chinese characters, no logos, no frame, no border, no watermark.
```

## 8. ฝนธนู → `volley.jpg`

```
Original card illustration for a card game inspired by the Chinese Three Kingdoms era. Card: "Arrow Volley".
Subject: a fortress wall with a rain of arrows arcing across the sky above it.
Style: traditional Chinese shadow puppet theatre (皮影戏). Everything is a flat cut-out shadow-puppet prop made of translucent dyed leather, with intricate punched lace-like patterns and visible rivets at the joints. Colors are rich but translucent: deep red, black, indigo, jade green and amber, glowing because a warm lantern lights them from behind. The props are pressed against a softly glowing parchment-white paper screen with a warm amber vignette, slight paper texture and a faint soft shadow edge.
Square image, aspect ratio 1:1, the subject large and filling the image, centered.
No control rods, no sticks, no wires or strings attached to anything. No people, no puppet figures, no faces, no hands, no human shapes. No animals or creatures of any kind. No photographs, no 3D rendering: only flat leather shadow-puppet props. No text, no letters, no Chinese characters, no logos, no frame, no border, no watermark.
```

## 9. ทัพโจรป่า → `barbarian.jpg`

```
Original card illustration for a card game inspired by the Chinese Three Kingdoms era. Card: "Bandit Horde".
Subject: many rough clubs, axes and ragged war banners bursting out of a dark forest.
Style: traditional Chinese shadow puppet theatre (皮影戏). Everything is a flat cut-out shadow-puppet prop made of translucent dyed leather, with intricate punched lace-like patterns and visible rivets at the joints. Colors are rich but translucent: deep red, black, indigo, jade green and amber, glowing because a warm lantern lights them from behind. The props are pressed against a softly glowing parchment-white paper screen with a warm amber vignette, slight paper texture and a faint soft shadow edge.
Square image, aspect ratio 1:1, the subject large and filling the image, centered.
No control rods, no sticks, no wires or strings attached to anything. No people, no puppet figures, no faces, no hands, no human shapes. No animals or creatures of any kind. No photographs, no 3D rendering: only flat leather shadow-puppet props. No text, no letters, no Chinese characters, no logos, no frame, no border, no watermark.
```

## 10. เสบียงหลวง → `supply.jpg`

```
Original card illustration for a card game inspired by the Chinese Three Kingdoms era. Card: "Royal Supplies".
Subject: full grain sacks and an open treasure chest hung from a carrying pole, royal court banners behind.
Style: traditional Chinese shadow puppet theatre (皮影戏). Everything is a flat cut-out shadow-puppet prop made of translucent dyed leather, with intricate punched lace-like patterns and visible rivets at the joints. Colors are rich but translucent: deep red, black, indigo, jade green and amber, glowing because a warm lantern lights them from behind. The props are pressed against a softly glowing parchment-white paper screen with a warm amber vignette, slight paper texture and a faint soft shadow edge.
Square image, aspect ratio 1:1, the subject large and filling the image, centered.
No control rods, no sticks, no wires or strings attached to anything. No people, no puppet figures, no faces, no hands, no human shapes. No animals or creatures of any kind. No photographs, no 3D rendering: only flat leather shadow-puppet props. No text, no letters, no Chinese characters, no logos, no frame, no border, no watermark.
```

## 11. งานเลี้ยงฉลอง → `feast.jpg`

```
Original card illustration for a card game inspired by the Chinese Three Kingdoms era. Card: "Victory Feast".
Subject: a low banquet table with wine jars, cups and dishes, lanterns hanging above.
Style: traditional Chinese shadow puppet theatre (皮影戏). Everything is a flat cut-out shadow-puppet prop made of translucent dyed leather, with intricate punched lace-like patterns and visible rivets at the joints. Colors are rich but translucent: deep red, black, indigo, jade green and amber, glowing because a warm lantern lights them from behind. The props are pressed against a softly glowing parchment-white paper screen with a warm amber vignette, slight paper texture and a faint soft shadow edge.
Square image, aspect ratio 1:1, the subject large and filling the image, centered.
No control rods, no sticks, no wires or strings attached to anything. No people, no puppet figures, no faces, no hands, no human shapes. No animals or creatures of any kind. No photographs, no 3D rendering: only flat leather shadow-puppet props. No text, no letters, no Chinese characters, no logos, no frame, no border, no watermark.
```

## 12. ยับยั้ง → `nullify.jpg`

```
Original card illustration for a card game inspired by the Chinese Three Kingdoms era. Card: "Nullify".
Subject: a feather fan held up before a scroll of an enemy plan that is tearing in half.
Style: traditional Chinese shadow puppet theatre (皮影戏). Everything is a flat cut-out shadow-puppet prop made of translucent dyed leather, with intricate punched lace-like patterns and visible rivets at the joints. Colors are rich but translucent: deep red, black, indigo, jade green and amber, glowing because a warm lantern lights them from behind. The props are pressed against a softly glowing parchment-white paper screen with a warm amber vignette, slight paper texture and a faint soft shadow edge.
Square image, aspect ratio 1:1, the subject large and filling the image, centered.
No control rods, no sticks, no wires or strings attached to anything. No people, no puppet figures, no faces, no hands, no human shapes. No animals or creatures of any kind. No photographs, no 3D rendering: only flat leather shadow-puppet props. No text, no letters, no Chinese characters, no logos, no frame, no border, no watermark.
```

## 13. สร้างพันธมิตร → `alliance.jpg`

```
Original card illustration for a card game inspired by the Chinese Three Kingdoms era. Card: "Alliance".
Subject: two halves of a round carved jade token being joined back together into one disc, tied with a red knotted cord, resting on an unrolled treaty scroll with two blank red seal marks side by side, a few peach blossoms around. A peaceful scene of friendship: no weapons, no spears, no banners, nothing crossed or clashing.
Style: traditional Chinese shadow puppet theatre (皮影戏). Everything is a flat cut-out shadow-puppet prop made of translucent dyed leather, with intricate punched lace-like patterns and visible rivets at the joints. Colors are rich but translucent: deep red, black, indigo, jade green and amber, glowing because a warm lantern lights them from behind. The props are pressed against a softly glowing parchment-white paper screen with a warm amber vignette, slight paper texture and a faint soft shadow edge.
Square image, aspect ratio 1:1, the subject large and filling the image, centered.
No control rods, no sticks, no wires or strings attached to anything. No people, no puppet figures, no faces, no hands, no human shapes. No animals or creatures of any kind. No photographs, no 3D rendering: only flat leather shadow-puppet props. No text, no letters, no Chinese characters, no logos, no frame, no border, no watermark.
```

## 14. ฟ้าผ่า → `lightning.jpg`

```
Original card illustration for a card game inspired by the Chinese Three Kingdoms era. Card: "Lightning".
Subject: a jagged cut-out lightning bolt striking down from dark clouds onto a broken war banner.
Style: traditional Chinese shadow puppet theatre (皮影戏). Everything is a flat cut-out shadow-puppet prop made of translucent dyed leather, with intricate punched lace-like patterns and visible rivets at the joints. Colors are rich but translucent: deep red, black, indigo, jade green and amber, glowing because a warm lantern lights them from behind. The props are pressed against a softly glowing parchment-white paper screen with a warm amber vignette, slight paper texture and a faint soft shadow edge.
Square image, aspect ratio 1:1, the subject large and filling the image, centered.
No control rods, no sticks, no wires or strings attached to anything. No people, no puppet figures, no faces, no hands, no human shapes. No animals or creatures of any kind. No photographs, no 3D rendering: only flat leather shadow-puppet props. No text, no letters, no Chinese characters, no logos, no frame, no border, no watermark.
```

## 15. กักบริเวณ → `confine.jpg`

```
Original card illustration for a card game inspired by the Chinese Three Kingdoms era. Card: "Confinement".
Subject: a wooden lattice cage with its door chained shut and a heavy padlock.
Style: traditional Chinese shadow puppet theatre (皮影戏). Everything is a flat cut-out shadow-puppet prop made of translucent dyed leather, with intricate punched lace-like patterns and visible rivets at the joints. Colors are rich but translucent: deep red, black, indigo, jade green and amber, glowing because a warm lantern lights them from behind. The props are pressed against a softly glowing parchment-white paper screen with a warm amber vignette, slight paper texture and a faint soft shadow edge.
Square image, aspect ratio 1:1, the subject large and filling the image, centered.
No control rods, no sticks, no wires or strings attached to anything. No people, no puppet figures, no faces, no hands, no human shapes. No animals or creatures of any kind. No photographs, no 3D rendering: only flat leather shadow-puppet props. No text, no letters, no Chinese characters, no logos, no frame, no border, no watermark.
```

# อาวุธ

## 16. กระบี่เหล็ก → `ironSword.jpg`

```
Original card illustration for a card game inspired by the Chinese Three Kingdoms era. Card: "Iron Sword".
Subject: a straight iron sword standing upright, point down, with a tassel on the hilt.
Style: traditional Chinese shadow puppet theatre (皮影戏). Everything is a flat cut-out shadow-puppet prop made of translucent dyed leather, with intricate punched lace-like patterns and visible rivets at the joints. Colors are rich but translucent: deep red, black, indigo, jade green and amber, glowing because a warm lantern lights them from behind. The props are pressed against a softly glowing parchment-white paper screen with a warm amber vignette, slight paper texture and a faint soft shadow edge.
Square image, aspect ratio 1:1, the subject large and filling the image, centered.
No control rods, no sticks, no wires or strings attached to anything. No people, no puppet figures, no faces, no hands, no human shapes. No animals or creatures of any kind. No photographs, no 3D rendering: only flat leather shadow-puppet props. No text, no letters, no Chinese characters, no logos, no frame, no border, no watermark.
```

## 17. ทวนยาว → `longSpear.jpg`

```
Original card illustration for a card game inspired by the Chinese Three Kingdoms era. Card: "Long Spear".
Subject: a long spear with a red tassel stretching diagonally across the image.
Style: traditional Chinese shadow puppet theatre (皮影戏). Everything is a flat cut-out shadow-puppet prop made of translucent dyed leather, with intricate punched lace-like patterns and visible rivets at the joints. Colors are rich but translucent: deep red, black, indigo, jade green and amber, glowing because a warm lantern lights them from behind. The props are pressed against a softly glowing parchment-white paper screen with a warm amber vignette, slight paper texture and a faint soft shadow edge.
Square image, aspect ratio 1:1, the subject large and filling the image, centered.
No control rods, no sticks, no wires or strings attached to anything. No people, no puppet figures, no faces, no hands, no human shapes. No animals or creatures of any kind. No photographs, no 3D rendering: only flat leather shadow-puppet props. No text, no letters, no Chinese characters, no logos, no frame, no border, no watermark.
```

## 18. หน้าไม้กล → `repeater.jpg`

```
Original card illustration for a card game inspired by the Chinese Three Kingdoms era. Card: "Repeating Crossbow".
Subject: a repeating crossbow with a stacked magazine of bolts, several bolts flying out in a line.
Style: traditional Chinese shadow puppet theatre (皮影戏). Everything is a flat cut-out shadow-puppet prop made of translucent dyed leather, with intricate punched lace-like patterns and visible rivets at the joints. Colors are rich but translucent: deep red, black, indigo, jade green and amber, glowing because a warm lantern lights them from behind. The props are pressed against a softly glowing parchment-white paper screen with a warm amber vignette, slight paper texture and a faint soft shadow edge.
Square image, aspect ratio 1:1, the subject large and filling the image, centered.
No control rods, no sticks, no wires or strings attached to anything. No people, no puppet figures, no faces, no hands, no human shapes. No animals or creatures of any kind. No photographs, no 3D rendering: only flat leather shadow-puppet props. No text, no letters, no Chinese characters, no logos, no frame, no border, no watermark.
```

## 19. คันธนูยักษ์ → `greatBow.jpg`

```
Original card illustration for a card game inspired by the Chinese Three Kingdoms era. Card: "Great Bow".
Subject: an enormous drawn bow with one arrow nocked, aimed far into the distance.
Style: traditional Chinese shadow puppet theatre (皮影戏). Everything is a flat cut-out shadow-puppet prop made of translucent dyed leather, with intricate punched lace-like patterns and visible rivets at the joints. Colors are rich but translucent: deep red, black, indigo, jade green and amber, glowing because a warm lantern lights them from behind. The props are pressed against a softly glowing parchment-white paper screen with a warm amber vignette, slight paper texture and a faint soft shadow edge.
Square image, aspect ratio 1:1, the subject large and filling the image, centered.
No control rods, no sticks, no wires or strings attached to anything. No people, no puppet figures, no faces, no hands, no human shapes. No animals or creatures of any kind. No photographs, no 3D rendering: only flat leather shadow-puppet props. No text, no letters, no Chinese characters, no logos, no frame, no border, no watermark.
```

## 20. ง้าวทะลวงเกราะ → `piercer.jpg`

```
Original card illustration for a card game inspired by the Chinese Three Kingdoms era. Card: "Armor-Piercing Halberd".
Subject: a single ornate crescent halberd (fangtian ji) standing diagonally on its own: a long spear point at the top with two crescent-moon blades on either side, a long carved shaft and a red tassel below the head. Only the halberd, no shield, no armor, no broken pieces.
Style: traditional Chinese shadow puppet theatre (皮影戏). Everything is a flat cut-out shadow-puppet prop made of translucent dyed leather, with intricate punched lace-like patterns and visible rivets at the joints. Colors are rich but translucent: deep red, black, indigo, jade green and amber, glowing because a warm lantern lights them from behind. The props are pressed against a softly glowing parchment-white paper screen with a warm amber vignette, slight paper texture and a faint soft shadow edge.
Square image, aspect ratio 1:1, the subject large and filling the image, centered.
No control rods, no sticks, no wires or strings attached to anything. No people, no puppet figures, no faces, no hands, no human shapes. No animals or creatures of any kind. No photographs, no 3D rendering: only flat leather shadow-puppet props. No text, no letters, no Chinese characters, no logos, no frame, no border, no watermark.
```

## 21. ดาบสายฟ้า → `thunderSword.jpg`

```
Original card illustration for a card game inspired by the Chinese Three Kingdoms era. Card: "Thunder Sword".
Subject: a sword pointing to the sky as a cut-out lightning bolt strikes the blade.
Style: traditional Chinese shadow puppet theatre (皮影戏). Everything is a flat cut-out shadow-puppet prop made of translucent dyed leather, with intricate punched lace-like patterns and visible rivets at the joints. Colors are rich but translucent: deep red, black, indigo, jade green and amber, glowing because a warm lantern lights them from behind. The props are pressed against a softly glowing parchment-white paper screen with a warm amber vignette, slight paper texture and a faint soft shadow edge.
Square image, aspect ratio 1:1, the subject large and filling the image, centered.
No control rods, no sticks, no wires or strings attached to anything. No people, no puppet figures, no faces, no hands, no human shapes. No animals or creatures of any kind. No photographs, no 3D rendering: only flat leather shadow-puppet props. No text, no letters, no Chinese characters, no logos, no frame, no border, no watermark.
```

## 22. ดาบเลือด → `bloodSword.jpg`

```
Original card illustration for a card game inspired by the Chinese Three Kingdoms era. Card: "Blood Sword".
Subject: a dark red sword with red ribbons streaming like blood from the blade.
Style: traditional Chinese shadow puppet theatre (皮影戏). Everything is a flat cut-out shadow-puppet prop made of translucent dyed leather, with intricate punched lace-like patterns and visible rivets at the joints. Colors are rich but translucent: deep red, black, indigo, jade green and amber, glowing because a warm lantern lights them from behind. The props are pressed against a softly glowing parchment-white paper screen with a warm amber vignette, slight paper texture and a faint soft shadow edge.
Square image, aspect ratio 1:1, the subject large and filling the image, centered.
No control rods, no sticks, no wires or strings attached to anything. No people, no puppet figures, no faces, no hands, no human shapes. No animals or creatures of any kind. No photographs, no 3D rendering: only flat leather shadow-puppet props. No text, no letters, no Chinese characters, no logos, no frame, no border, no watermark.
```

## 23. ธนูม่านศร → `veilBow.jpg`

```
Original card illustration for a card game inspired by the Chinese Three Kingdoms era. Card: "Arrow-Veil Bow".
Subject: a drawn bow with a curtain of arrows spreading out in a fan in front of it.
Style: traditional Chinese shadow puppet theatre (皮影戏). Everything is a flat cut-out shadow-puppet prop made of translucent dyed leather, with intricate punched lace-like patterns and visible rivets at the joints. Colors are rich but translucent: deep red, black, indigo, jade green and amber, glowing because a warm lantern lights them from behind. The props are pressed against a softly glowing parchment-white paper screen with a warm amber vignette, slight paper texture and a faint soft shadow edge.
Square image, aspect ratio 1:1, the subject large and filling the image, centered.
No control rods, no sticks, no wires or strings attached to anything. No people, no puppet figures, no faces, no hands, no human shapes. No animals or creatures of any kind. No photographs, no 3D rendering: only flat leather shadow-puppet props. No text, no letters, no Chinese characters, no logos, no frame, no border, no watermark.
```

# เกราะ/โล่

## 24. เกราะหนังแรด → `rhinoArmor.jpg`

```
Original card illustration for a card game inspired by the Chinese Three Kingdoms era. Card: "Rhino-Hide Armor".
Subject: a suit of thick layered leather lamellar armor on a stand, spears glancing off its chest.
Style: traditional Chinese shadow puppet theatre (皮影戏). Everything is a flat cut-out shadow-puppet prop made of translucent dyed leather, with intricate punched lace-like patterns and visible rivets at the joints. Colors are rich but translucent: deep red, black, indigo, jade green and amber, glowing because a warm lantern lights them from behind. The props are pressed against a softly glowing parchment-white paper screen with a warm amber vignette, slight paper texture and a faint soft shadow edge.
Square image, aspect ratio 1:1, the subject large and filling the image, centered.
No control rods, no sticks, no wires or strings attached to anything. No people, no puppet figures, no faces, no hands, no human shapes. No animals or creatures of any kind. No photographs, no 3D rendering: only flat leather shadow-puppet props. No text, no letters, no Chinese characters, no logos, no frame, no border, no watermark.
```

## 25. โล่หวาย → `rattan.jpg`

```
Original card illustration for a card game inspired by the Chinese Three Kingdoms era. Card: "Rattan Shield".
Subject: a woven rattan shield with arrows stuck harmlessly in the weave.
Style: traditional Chinese shadow puppet theatre (皮影戏). Everything is a flat cut-out shadow-puppet prop made of translucent dyed leather, with intricate punched lace-like patterns and visible rivets at the joints. Colors are rich but translucent: deep red, black, indigo, jade green and amber, glowing because a warm lantern lights them from behind. The props are pressed against a softly glowing parchment-white paper screen with a warm amber vignette, slight paper texture and a faint soft shadow edge.
Square image, aspect ratio 1:1, the subject large and filling the image, centered.
No control rods, no sticks, no wires or strings attached to anything. No people, no puppet figures, no faces, no hands, no human shapes. No animals or creatures of any kind. No photographs, no 3D rendering: only flat leather shadow-puppet props. No text, no letters, no Chinese characters, no logos, no frame, no border, no watermark.
```

## 26. โล่เหล็ก → `ironShield.jpg`

```
Original card illustration for a card game inspired by the Chinese Three Kingdoms era. Card: "Iron Shield".
Subject: a heavy rectangular iron shield studded with rivets, a sword blow bouncing off it.
Style: traditional Chinese shadow puppet theatre (皮影戏). Everything is a flat cut-out shadow-puppet prop made of translucent dyed leather, with intricate punched lace-like patterns and visible rivets at the joints. Colors are rich but translucent: deep red, black, indigo, jade green and amber, glowing because a warm lantern lights them from behind. The props are pressed against a softly glowing parchment-white paper screen with a warm amber vignette, slight paper texture and a faint soft shadow edge.
Square image, aspect ratio 1:1, the subject large and filling the image, centered.
No control rods, no sticks, no wires or strings attached to anything. No people, no puppet figures, no faces, no hands, no human shapes. No animals or creatures of any kind. No photographs, no 3D rendering: only flat leather shadow-puppet props. No text, no letters, no Chinese characters, no logos, no frame, no border, no watermark.
```

# ม้า

## 27. ม้าศึก → `warHorse.jpg`

```
Original card illustration for a card game inspired by the Chinese Three Kingdoms era. Card: "War Horse".
Subject: a heavy war horse with no rider, wearing ornate lamellar barding, standing proud.
Style: traditional Chinese shadow puppet theatre (皮影戏). Everything is a flat cut-out shadow-puppet prop made of translucent dyed leather, with intricate punched lace-like patterns and visible rivets at the joints. Colors are rich but translucent: deep red, black, indigo, jade green and amber, glowing because a warm lantern lights them from behind. The props are pressed against a softly glowing parchment-white paper screen with a warm amber vignette, slight paper texture and a faint soft shadow edge.
Square image, aspect ratio 1:1, the subject large and filling the image, centered.
No control rods, no sticks, no wires or strings attached to anything. No people, no puppet figures, no faces, no hands, no human shapes. The horse is the only creature, also a leather shadow puppet; no rider, no other animals. No photographs, no 3D rendering: only flat leather shadow-puppet props. No text, no letters, no Chinese characters, no logos, no frame, no border, no watermark.
```

## 28. ม้าเร็ว → `swiftHorse.jpg`

```
Original card illustration for a card game inspired by the Chinese Three Kingdoms era. Card: "Swift Horse".
Subject: a slender horse with no rider galloping at full speed, mane and tail streaming.
Style: traditional Chinese shadow puppet theatre (皮影戏). Everything is a flat cut-out shadow-puppet prop made of translucent dyed leather, with intricate punched lace-like patterns and visible rivets at the joints. Colors are rich but translucent: deep red, black, indigo, jade green and amber, glowing because a warm lantern lights them from behind. The props are pressed against a softly glowing parchment-white paper screen with a warm amber vignette, slight paper texture and a faint soft shadow edge.
Square image, aspect ratio 1:1, the subject large and filling the image, centered.
No control rods, no sticks, no wires or strings attached to anything. No people, no puppet figures, no faces, no hands, no human shapes. The horse is the only creature, also a leather shadow puppet; no rider, no other animals. No photographs, no 3D rendering: only flat leather shadow-puppet props. No text, no letters, no Chinese characters, no logos, no frame, no border, no watermark.
```

## 29. ม้าสายฟ้า → `thunderHorse.jpg`

```
Original card illustration for a card game inspired by the Chinese Three Kingdoms era. Card: "Thunder Horse".
Subject: a white horse with no rider rearing up on its hind legs, cut-out lightning bolts around its hooves.
Style: traditional Chinese shadow puppet theatre (皮影戏). Everything is a flat cut-out shadow-puppet prop made of translucent dyed leather, with intricate punched lace-like patterns and visible rivets at the joints. Colors are rich but translucent: deep red, black, indigo, jade green and amber, glowing because a warm lantern lights them from behind. The props are pressed against a softly glowing parchment-white paper screen with a warm amber vignette, slight paper texture and a faint soft shadow edge.
Square image, aspect ratio 1:1, the subject large and filling the image, centered.
No control rods, no sticks, no wires or strings attached to anything. No people, no puppet figures, no faces, no hands, no human shapes. The horse is the only creature, also a leather shadow puppet; no rider, no other animals. No photographs, no 3D rendering: only flat leather shadow-puppet props. No text, no letters, no Chinese characters, no logos, no frame, no border, no watermark.
```

# การ์ดใหม่ · ไฟ และ ไฟฟ้า

## 30. โจมตีไฟ → `fireStrike.jpg`

```
Original card illustration for a card game inspired by the Chinese Three Kingdoms era. Card: "Fire Attack".
Subject: a curved sword wreathed in cut-out flames, the blade slashing diagonally with a sweeping arc of fire trailing behind it, curling flame tongues and flying embers made of translucent red and amber leather.
Style: traditional Chinese shadow puppet theatre (皮影戏). Everything is a flat cut-out shadow-puppet prop made of translucent dyed leather, with intricate punched lace-like patterns and visible rivets at the joints. Colors are rich but translucent: deep red, black, indigo, jade green and amber, glowing because a warm lantern lights them from behind. The props are pressed against a softly glowing parchment-white paper screen with a warm amber vignette, slight paper texture and a faint soft shadow edge.
Square image, aspect ratio 1:1, the subject large and filling the image, centered.
No control rods, no sticks, no wires or strings attached to anything. No people, no puppet figures, no faces, no hands, no human shapes. No animals or creatures of any kind. No photographs, no 3D rendering: only flat leather shadow-puppet props. No text, no letters, no Chinese characters, no logos, no frame, no border, no watermark.
```

## 31. โจมตีไฟฟ้า → `thunderStrike.jpg`

```
Original card illustration for a card game inspired by the Chinese Three Kingdoms era. Card: "Lightning Attack".
Subject: a straight double-edged sword thrust forward, jagged cut-out lightning bolts crackling along the blade and branching out from its tip, small sparks and storm-cloud swirls made of translucent indigo and pale gold leather.
Style: traditional Chinese shadow puppet theatre (皮影戏). Everything is a flat cut-out shadow-puppet prop made of translucent dyed leather, with intricate punched lace-like patterns and visible rivets at the joints. Colors are rich but translucent: deep red, black, indigo, jade green and amber, glowing because a warm lantern lights them from behind. The props are pressed against a softly glowing parchment-white paper screen with a warm amber vignette, slight paper texture and a faint soft shadow edge.
Square image, aspect ratio 1:1, the subject large and filling the image, centered.
No control rods, no sticks, no wires or strings attached to anything. No people, no puppet figures, no faces, no hands, no human shapes. No animals or creatures of any kind. No photographs, no 3D rendering: only flat leather shadow-puppet props. No text, no letters, no Chinese characters, no logos, no frame, no border, no watermark.
```

## 32. ลอบเผาค่าย → `fireRaid.jpg`

```
Original card illustration for a card game inspired by the Chinese Three Kingdoms era. Card: "Camp Fire Raid".
Subject: a burning flaming arrow striking the roof of an army tent, flames bursting up from the tent and a supply cart beside it, a war banner on a pole catching fire, smoke curls and embers, all made of translucent red, amber and black leather.
Style: traditional Chinese shadow puppet theatre (皮影戏). Everything is a flat cut-out shadow-puppet prop made of translucent dyed leather, with intricate punched lace-like patterns and visible rivets at the joints. Colors are rich but translucent: deep red, black, indigo, jade green and amber, glowing because a warm lantern lights them from behind. The props are pressed against a softly glowing parchment-white paper screen with a warm amber vignette, slight paper texture and a faint soft shadow edge.
Square image, aspect ratio 1:1, the subject large and filling the image, centered.
No control rods, no sticks, no wires or strings attached to anything. No people, no puppet figures, no faces, no hands, no human shapes. No animals or creatures of any kind. No photographs, no 3D rendering: only flat leather shadow-puppet props. No text, no letters, no Chinese characters, no logos, no frame, no border, no watermark.
```

## 33. โซ่ตรวน → `chains.jpg`

```
Original card illustration for a card game inspired by the Chinese Three Kingdoms era. Card: "Iron Chains".
Subject: the chains are the hero of the image. One massive heavy iron chain with big thick oval links coils diagonally across the whole image in a bold S-curve, two open iron shackle cuffs hanging from its ends, a large ornate iron lock clasp in the center. Each link is a flat cut-out leather piece with punched lace patterns and rivets, dark indigo and black leather glowing amber at the edges. Only a small simple silhouette of a ship bow at the bottom corner, much smaller than the chain.
Style: traditional Chinese shadow puppet theatre (皮影戏). Everything is a flat cut-out shadow-puppet prop made of translucent dyed leather, with intricate punched lace-like patterns and visible rivets at the joints. Colors are rich but translucent: deep red, black, indigo, jade green and amber, glowing because a warm lantern lights them from behind. The props are pressed against a softly glowing parchment-white paper screen with a warm amber vignette, slight paper texture and a faint soft shadow edge.
Square image, aspect ratio 1:1, the chain large and filling the image, centered.
Flat 2D only, like a lantern-lit shadow-puppet screen: no wood grain realism, no painted 3D boats, no depth or perspective, no realistic metal shading.
No control rods, no sticks, no wires or strings attached to anything. No people, no puppet figures, no faces, no hands, no human shapes. No animals or creatures of any kind. No photographs, no 3D rendering. No text, no letters, no Chinese characters, no logos, no frame, no border, no watermark.
```
