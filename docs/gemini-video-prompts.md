# Prompt คลิปเคลื่อนไหวของขุนพล (รูปเป็นวิดีโอ)

ใช้แบบเดียวกับคลิปกวนอู: แต่ละตัวมี 2 คลิป
- **ท่ายืน (idle)** วนลูป 4 วินาที ใช้ในกรอบตัวละครตลอดเวลา
- **ท่าไม้ตาย (attack)** 3 วินาที เล่นตอนตัวละครใช้การ์ดโจมตี

**วิธีทำ (ทีละตัว):**
1. แนบรูปของตัวละครจาก `public/art/<ชื่อไฟล์>.jpg` เป็นภาพเริ่มต้น
2. คัดลอก prompt ทั้งกล่องไปวาง
3. ถ้าเลือกสัดส่วนได้ ให้เลือกแนวตั้ง 9:16 (ระบบจะตัดให้พอดีกรอบเอง)
4. ดาวน์โหลดเป็นไฟล์ **.mp4** (ไม่ต้องแปลงเป็น GIF ภาพจะคมกว่า)
5. ตั้งชื่อ `<ชื่อไฟล์>-idle.mp4` และ `<ชื่อไฟล์>-attack.mp4` แล้ว push ไว้ที่ `public/art/video/`

**ถ้าผลไม่ตรง สั่งแก้ต่อได้:**
- ขยับมากไป หรือหน้าเปลี่ยน: `Make the movement much more subtle and keep the face exactly the same.`
- ตอนวนลูปกระตุก: `Make the last frame identical to the first frame.`
- มีตัวหนังสือโผล่มา: `Remove all text.`
- มีสัตว์หรือคนใหม่โผล่มา: `Remove the new people and animals.`

## 1. เล่าปี่ (จ๊ก) → `liubei.jpg`

**ท่ายืน → `liubei-idle.mp4`**
```
Animate this exact illustration as a subtle, seamless looping idle animation, 4 seconds long.
Keep the character, pose, face, armor, colors, lighting and art style exactly the same as the image. The camera is completely still: no zoom, no pan, no camera shake.
Only small natural movements: the character breathes slowly (chest and shoulders rise and fall slightly), the cloak and the ribbons of the crown sway gently in a light wind, pink peach petals drift slowly across the scene, the soft emerald light along the sword glows and flickers.
The character does not walk, turn, speak or change pose. The face stays calm and steady, with at most one slow blink.
The last frame must match the first frame so the video loops seamlessly.
No text, no subtitles, no logos, no new objects, no new people, no animals.
```

**ท่าไม้ตาย → `liubei-attack.mp4`**
```
Animate this exact illustration as a short dramatic special-attack moment, 3 seconds long.
Keep the character, face, armor, weapon, colors and art style exactly the same as the image.
The character draws the twin swords and slashes forward in a crossing double strike toward the viewer. Two arcs of emerald light follow the blades, peach petals burst outward in the wind, the cloak whips behind him.
The camera pushes in slightly toward the character during the attack, then holds.
End on the character in a strong finishing pose.
No text, no subtitles, no logos, no new people, no animals.
```

## 2. เตียวหุย (จ๊ก) → `zhangfei.jpg`

**ท่ายืน → `zhangfei-idle.mp4`**
```
Animate this exact illustration as a subtle, seamless looping idle animation, 4 seconds long.
Keep the character, pose, face, armor, colors, lighting and art style exactly the same as the image. The camera is completely still: no zoom, no pan, no camera shake.
Only small natural movements: the character breathes slowly (chest and shoulders rise and fall slightly), the wild beard and headband tails stir in the wind, the green spirit-energy in the background swirls and ripples softly, small emerald lightning crackles along the spear blade now and then.
The character does not walk, turn, speak or change pose. The face stays calm and steady, with at most one slow blink.
The last frame must match the first frame so the video loops seamlessly.
No text, no subtitles, no logos, no new objects, no new people, no animals.
```

**ท่าไม้ตาย → `zhangfei-attack.mp4`**
```
Animate this exact illustration as a short dramatic special-attack moment, 3 seconds long.
Keep the character, face, armor, weapon, colors and art style exactly the same as the image.
The character roars, raises the wavy-bladed spear and thrusts it forward toward the viewer with all his strength. Emerald lightning explodes along the blade, the green spirit-energy behind him surges, debris and sparks fly outward.
The camera pushes in slightly toward the character during the attack, then holds.
End on the character in a strong finishing pose.
No text, no subtitles, no logos, no new people, no animals.
```

## 3. จูกัดเหลียง (จ๊ก) → `zhugeliang.jpg`

**ท่ายืน → `zhugeliang-idle.mp4`**
```
Animate this exact illustration as a subtle, seamless looping idle animation, 4 seconds long.
Keep the character, pose, face, armor, colors, lighting and art style exactly the same as the image. The camera is completely still: no zoom, no pan, no camera shake.
Only small natural movements: the character breathes slowly (chest and shoulders rise and fall slightly), the long sleeves and robe hem sway gently, the white feather fan moves very slightly, the green ribbons of wind circle slowly, the glowing eight-trigram symbols behind him pulse softly and the stars twinkle.
The character does not walk, turn, speak or change pose. The face stays calm and steady, with at most one slow blink.
The last frame must match the first frame so the video loops seamlessly.
No text, no subtitles, no logos, no new objects, no new people, no animals.
```

**ท่าไม้ตาย → `zhugeliang-attack.mp4`**
```
Animate this exact illustration as a short dramatic special-attack moment, 3 seconds long.
Keep the character, face, armor, weapon, colors and art style exactly the same as the image.
The character sweeps the feather fan forward in one graceful motion. A spiralling gust of emerald wind blasts toward the viewer, the eight-trigram symbols behind him flare bright and spin, the robe and sleeves billow.
The camera pushes in slightly toward the character during the attack, then holds.
End on the character in a strong finishing pose.
No text, no subtitles, no logos, no new people, no animals.
```

## 4. จูล่ง (จ๊ก) → `zhaoyun.jpg`

**ท่ายืน → `zhaoyun-idle.mp4`**
```
Animate this exact illustration as a subtle, seamless looping idle animation, 4 seconds long.
Keep the character, pose, face, armor, colors, lighting and art style exactly the same as the image. The camera is completely still: no zoom, no pan, no camera shake.
Only small natural movements: the character breathes slowly (chest and shoulders rise and fall slightly), the white cape and the red helmet tassel stream gently in the wind, the ribbons of green light curl slowly around him, the emerald glow along the spear tip shimmers.
The character does not walk, turn, speak or change pose. The face stays calm and steady, with at most one slow blink.
The last frame must match the first frame so the video loops seamlessly.
No text, no subtitles, no logos, no new objects, no new people, no animals.
```

**ท่าไม้ตาย → `zhaoyun-attack.mp4`**
```
Animate this exact illustration as a short dramatic special-attack moment, 3 seconds long.
Keep the character, face, armor, weapon, colors and art style exactly the same as the image.
The character spins the silver spear and lunges forward in a lightning-fast thrust toward the viewer. A spiral trail of emerald light follows the spear tip, the cape and the red tassel whip back, wind and sparks burst outward.
The camera pushes in slightly toward the character during the attack, then holds.
End on the character in a strong finishing pose.
No text, no subtitles, no logos, no new people, no animals.
```

## 5. โจโฉ (วุย) → `caocao.jpg`

**ท่ายืน → `caocao-idle.mp4`**
```
Animate this exact illustration as a subtle, seamless looping idle animation, 4 seconds long.
Keep the character, pose, face, armor, colors, lighting and art style exactly the same as the image. The camera is completely still: no zoom, no pan, no camera shake.
Only small natural movements: the character breathes slowly (chest and shoulders rise and fall slightly), the cloak edges and the crown ribbons stir slightly, the icy blue lightning in the stormy sky flickers now and then, the cold blue light on the sword glows softly.
The character does not walk, turn, speak or change pose. The face stays calm and steady, with at most one slow blink.
The last frame must match the first frame so the video loops seamlessly.
No text, no subtitles, no logos, no new objects, no new people, no animals.
```

**ท่าไม้ตาย → `caocao-attack.mp4`**
```
Animate this exact illustration as a short dramatic special-attack moment, 3 seconds long.
Keep the character, face, armor, weapon, colors and art style exactly the same as the image.
The character draws the sword in one swift motion and cuts forward toward the viewer. A crescent of icy blue light follows the blade, blue lightning strikes in the sky behind him, frost shards burst outward.
The camera pushes in slightly toward the character during the attack, then holds.
End on the character in a strong finishing pose.
No text, no subtitles, no logos, no new people, no animals.
```

## 6. สุมาอี้ (วุย) → `simayi.jpg`

**ท่ายืน → `simayi-idle.mp4`**
```
Animate this exact illustration as a subtle, seamless looping idle animation, 4 seconds long.
Keep the character, pose, face, armor, colors, lighting and art style exactly the same as the image. The camera is completely still: no zoom, no pan, no camera shake.
Only small natural movements: the character breathes slowly (chest and shoulders rise and fall slightly), the wide sleeves and robe sway very slightly, the coils of icy blue smoke curl and drift slowly around him, the fog rolls across the fortress wall, the moon glows softly.
The character does not walk, turn, speak or change pose. The face stays calm and steady, with at most one slow blink.
The last frame must match the first frame so the video loops seamlessly.
No text, no subtitles, no logos, no new objects, no new people, no animals.
```

**ท่าไม้ตาย → `simayi-attack.mp4`**
```
Animate this exact illustration as a short dramatic special-attack moment, 3 seconds long.
Keep the character, face, armor, weapon, colors and art style exactly the same as the image.
The character opens his hands and pushes them forward. The coils of icy blue smoke gather and blast toward the viewer like a striking wave, shadows surge, the robe billows and the fog swirls violently.
The camera pushes in slightly toward the character during the attack, then holds.
End on the character in a strong finishing pose.
No text, no subtitles, no logos, no new people, no animals.
```

## 7. แฮหัวตุ้น (วุย) → `xiahoudun.jpg`

**ท่ายืน → `xiahoudun-idle.mp4`**
```
Animate this exact illustration as a subtle, seamless looping idle animation, 4 seconds long.
Keep the character, pose, face, armor, colors, lighting and art style exactly the same as the image. The camera is completely still: no zoom, no pan, no camera shake.
Only small natural movements: the character breathes slowly (chest and shoulders rise and fall slightly), the red helmet plume and the cloak stir in the wind, the icy blue fire on the broad blade flickers and dances, embers and smoke drift slowly in the background.
The character does not walk, turn, speak or change pose. The face stays calm and steady, with at most one slow blink.
The last frame must match the first frame so the video loops seamlessly.
No text, no subtitles, no logos, no new objects, no new people, no animals.
```

**ท่าไม้ตาย → `xiahoudun-attack.mp4`**
```
Animate this exact illustration as a short dramatic special-attack moment, 3 seconds long.
Keep the character, face, armor, weapon, colors and art style exactly the same as the image.
The character raises the broad blade with both hands and brings it down in one heavy strike toward the viewer. The icy blue fire on the blade flares into a huge arc, the red plume whips, sparks and blue embers burst outward.
The camera pushes in slightly toward the character during the attack, then holds.
End on the character in a strong finishing pose.
No text, no subtitles, no logos, no new people, no animals.
```

## 8. เตียวเลี้ยว (วุย) → `zhangliao.jpg`

**ท่ายืน → `zhangliao-idle.mp4`**
```
Animate this exact illustration as a subtle, seamless looping idle animation, 4 seconds long.
Keep the character, pose, face, armor, colors, lighting and art style exactly the same as the image. The camera is completely still: no zoom, no pan, no camera shake.
Only small natural movements: the character breathes slowly (chest and shoulders rise and fall slightly), the cloak and the red tassel stream in the wind, blue lightning crackles softly along the halberd, ice shards and snow drift slowly in the air.
The character does not walk, turn, speak or change pose. The face stays calm and steady, with at most one slow blink.
The last frame must match the first frame so the video loops seamlessly.
No text, no subtitles, no logos, no new objects, no new people, no animals.
```

**ท่าไม้ตาย → `zhangliao-attack.mp4`**
```
Animate this exact illustration as a short dramatic special-attack moment, 3 seconds long.
Keep the character, face, armor, weapon, colors and art style exactly the same as the image.
The character charges a step forward and swings the halberd in a wide sweeping strike toward the viewer. Blue lightning bursts along the blade, a wave of ice shards explodes from the ground, the cloak whips behind him.
The camera pushes in slightly toward the character during the attack, then holds.
End on the character in a strong finishing pose.
No text, no subtitles, no logos, no new people, no animals.
```

## 9. กุยแก (วุย) → `guojia.jpg`

**ท่ายืน → `guojia-idle.mp4`**
```
Animate this exact illustration as a subtle, seamless looping idle animation, 4 seconds long.
Keep the character, pose, face, armor, colors, lighting and art style exactly the same as the image. The camera is completely still: no zoom, no pan, no camera shake.
Only small natural movements: the character breathes slowly (chest and shoulders rise and fall slightly), the robe sleeves sway gently, the folding fan moves very slightly, the glowing blue glyph circles rotate slowly in the air, the cold blue mist drifts.
The character does not walk, turn, speak or change pose. The face stays calm and steady, with at most one slow blink.
The last frame must match the first frame so the video loops seamlessly.
No text, no subtitles, no logos, no new objects, no new people, no animals.
```

**ท่าไม้ตาย → `guojia-attack.mp4`**
```
Animate this exact illustration as a short dramatic special-attack moment, 3 seconds long.
Keep the character, face, armor, weapon, colors and art style exactly the same as the image.
The character snaps the folding fan shut and points it forward. The floating blue glyph circles spin fast and fire a beam of blue light toward the viewer, papers and mist burst outward, the robe billows.
The camera pushes in slightly toward the character during the attack, then holds.
End on the character in a strong finishing pose.
No text, no subtitles, no logos, no new people, no animals.
```

## 10. ซุนกวน (ง่อ) → `sunquan.jpg`

**ท่ายืน → `sunquan-idle.mp4`**
```
Animate this exact illustration as a subtle, seamless looping idle animation, 4 seconds long.
Keep the character, pose, face, armor, colors, lighting and art style exactly the same as the image. The camera is completely still: no zoom, no pan, no camera shake.
Only small natural movements: the character breathes slowly (chest and shoulders rise and fall slightly), the crimson cape and the crown ribbons sway in the warm wind, the red flame along the sword flickers, glowing embers drift upward from the river.
The character does not walk, turn, speak or change pose. The face stays calm and steady, with at most one slow blink.
The last frame must match the first frame so the video loops seamlessly.
No text, no subtitles, no logos, no new objects, no new people, no animals.
```

**ท่าไม้ตาย → `sunquan-attack.mp4`**
```
Animate this exact illustration as a short dramatic special-attack moment, 3 seconds long.
Keep the character, face, armor, weapon, colors and art style exactly the same as the image.
The character lifts the flaming sword high and slashes down toward the viewer. A wave of red-gold fire follows the blade, embers explode outward, the crimson cape whips in the blast.
The camera pushes in slightly toward the character during the attack, then holds.
End on the character in a strong finishing pose.
No text, no subtitles, no logos, no new people, no animals.
```

## 11. จิวยี่ (ง่อ) → `zhouyu.jpg`

**ท่ายืน → `zhouyu-idle.mp4`**
```
Animate this exact illustration as a subtle, seamless looping idle animation, 4 seconds long.
Keep the character, pose, face, armor, colors, lighting and art style exactly the same as the image. The camera is completely still: no zoom, no pan, no camera shake.
Only small natural movements: the character breathes slowly (chest and shoulders rise and fall slightly), the red headband tails and the robe stir in the hot wind, the ribbons of fire on the sword flicker and curl, the burning ships in the background glow and sparks rise slowly.
The character does not walk, turn, speak or change pose. The face stays calm and steady, with at most one slow blink.
The last frame must match the first frame so the video loops seamlessly.
No text, no subtitles, no logos, no new objects, no new people, no animals.
```

**ท่าไม้ตาย → `zhouyu-attack.mp4`**
```
Animate this exact illustration as a short dramatic special-attack moment, 3 seconds long.
Keep the character, face, armor, weapon, colors and art style exactly the same as the image.
The character swings the sword in a wide arc toward the viewer. The ribbons of fire unfurl into a huge burning crescent, sparks spiral outward, the headband and robe whip in the heat.
The camera pushes in slightly toward the character during the attack, then holds.
End on the character in a strong finishing pose.
No text, no subtitles, no logos, no new people, no animals.
```

## 12. ซุนซ่างเซียง (ง่อ) → `sunshangxiang.jpg`

**ท่ายืน → `sunshangxiang-idle.mp4`**
```
Animate this exact illustration as a subtle, seamless looping idle animation, 4 seconds long.
Keep the character, pose, face, armor, colors, lighting and art style exactly the same as the image. The camera is completely still: no zoom, no pan, no camera shake.
Only small natural movements: the character breathes slowly (chest and shoulders rise and fall slightly), loose strands of hair and the hanging ornaments sway gently, the fire arrow on the bow flickers, the red lanterns glow and embers drift slowly.
The character does not walk, turn, speak or change pose. The face stays calm and steady, with at most one slow blink.
The last frame must match the first frame so the video loops seamlessly.
No text, no subtitles, no logos, no new objects, no new people, no animals.
```

**ท่าไม้ตาย → `sunshangxiang-attack.mp4`**
```
Animate this exact illustration as a short dramatic special-attack moment, 3 seconds long.
Keep the character, face, armor, weapon, colors and art style exactly the same as the image.
The character pulls the bowstring fully back and releases. The fire arrow shoots straight toward the viewer, leaving a blazing trail, the bow flares with light, sparks and embers burst outward.
The camera pushes in slightly toward the character during the attack, then holds.
End on the character in a strong finishing pose.
No text, no subtitles, no logos, no new people, no animals.
```

## 13. กำเหลง (ง่อ) → `ganning.jpg`

**ท่ายืน → `ganning-idle.mp4`**
```
Animate this exact illustration as a subtle, seamless looping idle animation, 4 seconds long.
Keep the character, pose, face, armor, colors, lighting and art style exactly the same as the image. The camera is completely still: no zoom, no pan, no camera shake.
Only small natural movements: the character breathes slowly (chest and shoulders rise and fall slightly), the feathers in the hair and the bells on the belt sway slightly, the orange fire on the twin hooked blades flickers, flaming arrows streak far away in the background.
The character does not walk, turn, speak or change pose. The face stays calm and steady, with at most one slow blink.
The last frame must match the first frame so the video loops seamlessly.
No text, no subtitles, no logos, no new objects, no new people, no animals.
```

**ท่าไม้ตาย → `ganning-attack.mp4`**
```
Animate this exact illustration as a short dramatic special-attack moment, 3 seconds long.
Keep the character, face, armor, weapon, colors and art style exactly the same as the image.
The character crosses the twin hooked blades and then slashes them outward in an X toward the viewer. Two arcs of orange fire follow the blades, the bells swing, sparks and burning splinters fly outward.
The camera pushes in slightly toward the character during the attack, then holds.
End on the character in a strong finishing pose.
No text, no subtitles, no logos, no new people, no animals.
```

## 14. ลกซุน (ง่อ) → `luxun.jpg`

**ท่ายืน → `luxun-idle.mp4`**
```
Animate this exact illustration as a subtle, seamless looping idle animation, 4 seconds long.
Keep the character, pose, face, armor, colors, lighting and art style exactly the same as the image. The camera is completely still: no zoom, no pan, no camera shake.
Only small natural movements: the character breathes slowly (chest and shoulders rise and fall slightly), the robe sleeves and cap ribbons sway gently, the ribbons of fire from the scroll curl and flicker slowly, the distant wall of fire glows and sparks rise.
The character does not walk, turn, speak or change pose. The face stays calm and steady, with at most one slow blink.
The last frame must match the first frame so the video loops seamlessly.
No text, no subtitles, no logos, no new objects, no new people, no animals.
```

**ท่าไม้ตาย → `luxun-attack.mp4`**
```
Animate this exact illustration as a short dramatic special-attack moment, 3 seconds long.
Keep the character, face, armor, weapon, colors and art style exactly the same as the image.
The character unrolls the scroll with a sharp flick. The ribbons of fire leap out and rush toward the viewer as a roaring wave of flame, sparks spiral outward, the robe billows in the heat.
The camera pushes in slightly toward the character during the attack, then holds.
End on the character in a strong finishing pose.
No text, no subtitles, no logos, no new people, no animals.
```

## 15. ลิโป้ (อิสระ) → `lubu.jpg`

**ท่ายืน → `lubu-idle.mp4`**
```
Animate this exact illustration as a subtle, seamless looping idle animation, 4 seconds long.
Keep the character, pose, face, armor, colors, lighting and art style exactly the same as the image. The camera is completely still: no zoom, no pan, no camera shake.
Only small natural movements: the character breathes slowly (chest and shoulders rise and fall slightly), the two long pheasant feathers on the crown sway in the wind, violet lightning crackles along the halberd now and then, the blood-red moon glows and smoke drifts.
The character does not walk, turn, speak or change pose. The face stays calm and steady, with at most one slow blink.
The last frame must match the first frame so the video loops seamlessly.
No text, no subtitles, no logos, no new objects, no new people, no animals.
```

**ท่าไม้ตาย → `lubu-attack.mp4`**
```
Animate this exact illustration as a short dramatic special-attack moment, 3 seconds long.
Keep the character, face, armor, weapon, colors and art style exactly the same as the image.
The character spins the crescent halberd overhead and cleaves it down toward the viewer with terrifying force. Violet lightning explodes from the blade, the pheasant feathers whip, debris and violet sparks burst outward.
The camera pushes in slightly toward the character during the attack, then holds.
End on the character in a strong finishing pose.
No text, no subtitles, no logos, no new people, no animals.
```

## 16. เตียวเสี้ยน (อิสระ) → `diaochan.jpg`

**ท่ายืน → `diaochan-idle.mp4`**
```
Animate this exact illustration as a subtle, seamless looping idle animation, 4 seconds long.
Keep the character, pose, face, armor, colors, lighting and art style exactly the same as the image. The camera is completely still: no zoom, no pan, no camera shake.
Only small natural movements: the character breathes slowly (chest and shoulders rise and fall slightly), strands of hair, the hair ornaments and the silk sleeves sway gently, the violet ribbons of moonlight curl slowly around her, the floating lanterns bob and petals drift.
The character does not walk, turn, speak or change pose. The face stays calm and steady, with at most one slow blink.
The last frame must match the first frame so the video loops seamlessly.
No text, no subtitles, no logos, no new objects, no new people, no animals.
```

**ท่าไม้ตาย → `diaochan-attack.mp4`**
```
Animate this exact illustration as a short dramatic special-attack moment, 3 seconds long.
Keep the character, face, armor, weapon, colors and art style exactly the same as the image.
The character twirls gracefully and sweeps the round silk fan forward. A spiralling stream of violet moonlight and petals rushes toward the viewer, the silk sleeves flow in an arc, the lanterns sway.
The camera pushes in slightly toward the character during the attack, then holds.
End on the character in a strong finishing pose.
No text, no subtitles, no logos, no new people, no animals.
```

## 17. ตั๋งโต๊ะ (อิสระ) → `dongzhuo.jpg`

**ท่ายืน → `dongzhuo-idle.mp4`**
```
Animate this exact illustration as a subtle, seamless looping idle animation, 4 seconds long.
Keep the character, pose, face, armor, colors, lighting and art style exactly the same as the image. The camera is completely still: no zoom, no pan, no camera shake.
Only small natural movements: the character breathes slowly (chest and shoulders rise and fall slightly), the hat ribbons and robe edges stir slightly, the dark violet smoke curls slowly around him, the gold coins glint, the burning city in the background flickers.
The character does not walk, turn, speak or change pose. The face stays calm and steady, with at most one slow blink.
The last frame must match the first frame so the video loops seamlessly.
No text, no subtitles, no logos, no new objects, no new people, no animals.
```

**ท่าไม้ตาย → `dongzhuo-attack.mp4`**
```
Animate this exact illustration as a short dramatic special-attack moment, 3 seconds long.
Keep the character, face, armor, weapon, colors and art style exactly the same as the image.
The character sneers and thrusts one fist forward. The dark violet smoke and gold coins surge toward the viewer in a crushing wave, the robe billows, sparks and smoke burst outward.
The camera pushes in slightly toward the character during the attack, then holds.
End on the character in a strong finishing pose.
No text, no subtitles, no logos, no new people, no animals.
```

## 18. พี่ใหญ่ติน (อิสระ) → `tin.jpg`

**ท่ายืน → `tin-idle.mp4`**
```
Animate this exact illustration as a subtle, seamless looping idle animation, 4 seconds long.
Keep the character, pose, face, armor, colors, lighting and art style exactly the same as the image. The camera is completely still: no zoom, no pan, no camera shake.
Only small natural movements: the character breathes slowly (chest and shoulders rise and fall slightly), the golden cape and the shoulder ribbons stir slowly in the wind, smoke and red mist drift low across the ground, the crown and gold armor glint, the character stays seated with a calm, heavy presence.
The character does not walk, turn, speak or change pose. The face stays calm and steady, with at most one slow blink.
The last frame must match the first frame so the video loops seamlessly.
No text, no subtitles, no logos, no new objects, no new people, no animals.
```

**ท่าไม้ตาย → `tin-attack.mp4`**
```
Animate this exact illustration as a short dramatic special-attack moment, 3 seconds long.
Keep the character, face, armor, weapon, colors and art style exactly the same as the image.
The character rises from the seat, grips the tall red-handled polearm and swings it forward toward the viewer in one crushing blow. A shockwave of red light and dust bursts out, the golden cape whips, the ribbons on the polearm fly.
The camera pushes in slightly toward the character during the attack, then holds.
End on the character in a strong finishing pose.
No text, no subtitles, no logos, no new people, no animals.
```

## 19. อ้วนเสี้ยว (อิสระ) → `yuanshao.jpg`

**ท่ายืน → `yuanshao-idle.mp4`**
```
Animate this exact illustration as a subtle, seamless looping idle animation, 4 seconds long.
Keep the character, pose, face, armor, colors, lighting and art style exactly the same as the image. The camera is completely still: no zoom, no pan, no camera shake.
Only small natural movements: the character breathes slowly (chest and shoulders rise and fall slightly), the cloak and crown ribbons sway in the wind, the banners in the background wave, the violet light on the raised sword shimmers, shafts of light shift through the clouds.
The character does not walk, turn, speak or change pose. The face stays calm and steady, with at most one slow blink.
The last frame must match the first frame so the video loops seamlessly.
No text, no subtitles, no logos, no new objects, no new people, no animals.
```

**ท่าไม้ตาย → `yuanshao-attack.mp4`**
```
Animate this exact illustration as a short dramatic special-attack moment, 3 seconds long.
Keep the character, face, armor, weapon, colors and art style exactly the same as the image.
The character brings the raised sword down in a commanding strike toward the viewer. A wave of violet-gold light bursts from the blade, the banners behind him whip in the blast, the cloak billows.
The camera pushes in slightly toward the character during the attack, then holds.
End on the character in a strong finishing pose.
No text, no subtitles, no logos, no new people, no animals.
```

## 20. ฮัวโต๋ (อิสระ) → `huatuo.jpg`

**ท่ายืน → `huatuo-idle.mp4`**
```
Animate this exact illustration as a subtle, seamless looping idle animation, 4 seconds long.
Keep the character, pose, face, armor, colors, lighting and art style exactly the same as the image. The camera is completely still: no zoom, no pan, no camera shake.
Only small natural movements: the character breathes slowly (chest and shoulders rise and fall slightly), the long white beard and robe sleeves sway gently, the violet healing light swirls slowly, the floating needles drift and glint, the glowing plants pulse softly.
The character does not walk, turn, speak or change pose. The face stays calm and steady, with at most one slow blink.
The last frame must match the first frame so the video loops seamlessly.
No text, no subtitles, no logos, no new objects, no new people, no animals.
```

**ท่าไม้ตาย → `huatuo-attack.mp4`**
```
Animate this exact illustration as a short dramatic special-attack moment, 3 seconds long.
Keep the character, face, armor, weapon, colors and art style exactly the same as the image.
The character flicks one hand forward. The floating acupuncture needles fly toward the viewer in a glowing violet stream, the healing light flares around the gourd, the beard and sleeves sway in the gust.
The camera pushes in slightly toward the character during the attack, then holds.
End on the character in a strong finishing pose.
No text, no subtitles, no logos, no new people, no animals.
```

## กวนอู (จ๊ก) → `guanyu.jpg`

ทำแล้ว: `guanyu-idle.mp4` และ `guanyu-attack.mp4`
