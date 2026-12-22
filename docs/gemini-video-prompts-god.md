# Prompt คลิปเคลื่อนไหวของขุนพลเทพ (รูปเป็นวิดีโอ)

แบบเดียวกับคลิปขุนพลปกติ: แต่ละตัวมี 2 คลิป
- **ท่ายืน (idle)** วนลูป 4 วินาที ใช้ในกรอบตัวละครตลอดเวลา
- **ท่าไม้ตาย (attack)** 3 วินาที เล่นตอนตัวละครใช้การ์ดโจมตี

ซุนกวนเทพมีเพิ่ม: ท่ายืนของร่างคุนและร่างเผิง และคลิปแปลงร่าง 2 คลิป

**วิธีทำ (ทีละตัว):**
1. แนบรูปของตัวละครจาก `public/art/<ชื่อไฟล์>.jpg` เป็นภาพเริ่มต้น
2. คัดลอก prompt ทั้งกล่องไปวาง
3. ถ้าเลือกสัดส่วนได้ ให้เลือกแนวตั้ง 9:16 (ระบบจะตัดให้พอดีกรอบเอง)
4. ดาวน์โหลดเป็นไฟล์ **.mp4**
5. ตั้งชื่อตามที่ระบุ แล้ว push ไว้ที่ `public/art/video/`

**ถ้าผลไม่ตรง สั่งแก้ต่อได้:**
- ขยับมากไป หรือหน้าเปลี่ยน: `Make the movement much more subtle and keep the face exactly the same.`
- ตอนวนลูปกระตุก: `Make the last frame identical to the first frame.`
- มีตัวหนังสือโผล่มา: `Remove all text.`
- มีคนหรือสัตว์ตัวใหม่โผล่มา: `Remove the new people and creatures; keep only the ones in the image.`

## 1. เล่าปี่เทพ (Liu Bei, God) · จ๊ก → `liubeigod.jpg`

**ท่ายืน → `liubeigod-idle.mp4`**
```
Animate this exact illustration as a seamless looping idle animation of a god, 4 seconds long.
Keep the character, pose, face, armor, colors, lighting and art style exactly the same as the image. The camera is completely still: no zoom, no pan, no camera shake.
The god levitates and breathes slowly, his long white hair and cream-and-jade robes ripple in a slow divine wind. The ring of glowing jade swords orbits slowly around him, each blade shimmering. The jade dragon behind him coils and breathes, its whiskers floating. Pink petals and golden particles drift through the air, the clouds roll softly.
The character keeps the same pose and does not walk or speak. The face stays steady and fierce, with at most one slow blink.
The last frame must match the first frame so the video loops seamlessly.
No text, no subtitles, no logos, no new objects, no new people, no new creatures.
```

**ท่าไม้ตาย → `liubeigod-attack.mp4`**
```
Animate this exact illustration as a short, epic god-tier special-attack moment, 3 seconds long, more powerful and spectacular than an ordinary warrior.
Keep the character, face, armor, weapon, the spirit beast, colors and art style exactly the same as the image.
He sweeps both open hands forward and the whole ring of jade swords spins faster and faster, then launches toward the viewer as a storm of glowing flying blades. The jade dragon roars and dives along with the swords, emerald light and petals exploding outward.
The camera pushes in toward the character during the attack, a brief shockwave shakes the frame, then holds.
End on the character in a strong finishing pose with the energy slowly fading.
No text, no subtitles, no logos, no new people, no new creatures.
```

## 2. กวนอูเทพ (Guan Yu, God) · จ๊ก → `guanyugod.jpg`

**ท่ายืน → `guanyugod-idle.mp4`**
```
Animate this exact illustration as a seamless looping idle animation of a god, 4 seconds long.
Keep the character, pose, face, armor, colors, lighting and art style exactly the same as the image. The camera is completely still: no zoom, no pan, no camera shake.
He holds the mid-leap pose; his long black beard, green war cloak and hair flow in a strong wind. Green spirit fire flickers and crawls along the glaive blade and his armor. The green fire dragon behind him writhes and breathes. Embers and small rock fragments float slowly upward from the cracked ground.
The character keeps the same pose and does not walk or speak. The face stays steady and fierce, with at most one slow blink.
The last frame must match the first frame so the video loops seamlessly.
No text, no subtitles, no logos, no new objects, no new people, no new creatures.
```

**ท่าไม้ตาย → `guanyugod-attack.mp4`**
```
Animate this exact illustration as a short, epic god-tier special-attack moment, 3 seconds long, more powerful and spectacular than an ordinary warrior.
Keep the character, face, armor, weapon, the spirit beast, colors and art style exactly the same as the image.
He swings the great green-dragon glaive in a huge overhead arc and slams it down toward the viewer. A crescent wave of green fire splits the ground open, the green fire dragon roars and surges forward along the blade, rocks and embers explode outward.
The camera pushes in toward the character during the attack, a brief shockwave shakes the frame, then holds.
End on the character in a strong finishing pose with the energy slowly fading.
No text, no subtitles, no logos, no new people, no new creatures.
```

## 3. โจโฉเทพ (Cao Cao, God) · วุย → `caocaogod.jpg`

**ท่ายืน → `caocaogod-idle.mp4`**
```
Animate this exact illustration as a seamless looping idle animation of a god, 4 seconds long.
Keep the character, pose, face, armor, colors, lighting and art style exactly the same as the image. The camera is completely still: no zoom, no pan, no camera shake.
He stays seated on the black crystal throne, breathing slowly, his white hair and dark cape stirring in a cold wind. Blue lightning crackles over the throne spikes and along his sword. The black-and-blue qilin behind him breathes, its eyes glowing and its mane of blue flame flickering. Snow and ice particles drift.
The character keeps the same pose and does not walk or speak. The face stays steady and fierce, with at most one slow blink.
The last frame must match the first frame so the video loops seamlessly.
No text, no subtitles, no logos, no new objects, no new people, no new creatures.
```

**ท่าไม้ตาย → `caocaogod-attack.mp4`**
```
Animate this exact illustration as a short, epic god-tier special-attack moment, 3 seconds long, more powerful and spectacular than an ordinary warrior.
Keep the character, face, armor, weapon, the spirit beast, colors and art style exactly the same as the image.
He rises from the throne and points the sword straight at the viewer. Blue lightning bursts from the throne, the qilin leaps forward over his shoulder roaring, and a blast of blue lightning and ice shards tears toward the viewer.
The camera pushes in toward the character during the attack, a brief shockwave shakes the frame, then holds.
End on the character in a strong finishing pose with the energy slowly fading.
No text, no subtitles, no logos, no new people, no new creatures.
```

## 4. สุมาอี้เทพ (Sima Yi, God) · วุย → `simayigod.jpg`

**ท่ายืน → `simayigod-idle.mp4`**
```
Animate this exact illustration as a seamless looping idle animation of a god, 4 seconds long.
Keep the character, pose, face, armor, colors, lighting and art style exactly the same as the image. The camera is completely still: no zoom, no pan, no camera shake.
He floats calmly, robes and long silver hair drifting as if underwater. The glowing constellation circle in front of his hand slowly rotates, its star symbols twinkling one by one. The silver wolf-spirit mist swirls around him, the full moon glows and thin clouds pass. Tiny stars sparkle in the air.
The character keeps the same pose and does not walk or speak. The face stays steady and fierce, with at most one slow blink.
The last frame must match the first frame so the video loops seamlessly.
No text, no subtitles, no logos, no new objects, no new people, no new creatures.
```

**ท่าไม้ตาย → `simayigod-attack.mp4`**
```
Animate this exact illustration as a short, epic god-tier special-attack moment, 3 seconds long, more powerful and spectacular than an ordinary warrior.
Keep the character, face, armor, weapon, the spirit beast, colors and art style exactly the same as the image.
He thrusts his palm forward; the constellation circle spins fast and expands, stars align into a beam, and a blinding beam of starlight and a howling silver wolf-spirit shoot out of the circle toward the viewer.
The camera pushes in toward the character during the attack, a brief shockwave shakes the frame, then holds.
End on the character in a strong finishing pose with the energy slowly fading.
No text, no subtitles, no logos, no new people, no new creatures.
```

## 5. ซุนกวนเทพ (Sun Quan, God) · ง่อ → `sunquangod.jpg`

**ท่ายืน → `sunquangod-idle.mp4`**
```
Animate this exact illustration as a seamless looping idle animation of a god, 4 seconds long.
Keep the character, pose, face, armor, colors, lighting and art style exactly the same as the image. The camera is completely still: no zoom, no pan, no camera shake.
He hovers above the stormy sea, breathing, his crimson-and-teal wings flexing slightly. His reddish beard and cape whip in the wind. Red lightning flickers across the clouds and along his gauntlets. The giant whale behind him in the sky swims slowly, waves churn and spray below.
The character keeps the same pose and does not walk or speak. The face stays steady and fierce, with at most one slow blink.
The last frame must match the first frame so the video loops seamlessly.
No text, no subtitles, no logos, no new objects, no new people, no new creatures.
```

**ท่าไม้ตาย → `sunquangod-attack.mp4`**
```
Animate this exact illustration as a short, epic god-tier special-attack moment, 3 seconds long, more powerful and spectacular than an ordinary warrior.
Keep the character, face, armor, weapon, the spirit beast, colors and art style exactly the same as the image.
He beats his giant wings once and raises both arms; a huge spiralling waterspout rises from the sea, red lightning runs through it, the giant whale breaches and crashes down, and the storm of water and lightning blasts toward the viewer.
The camera pushes in toward the character during the attack, a brief shockwave shakes the frame, then holds.
End on the character in a strong finishing pose with the energy slowly fading.
No text, no subtitles, no logos, no new people, no new creatures.
```

## 6. จิวยี่เทพ (Zhou Yu, God) · ง่อ → `zhouyugod.jpg`

**ท่ายืน → `zhouyugod-idle.mp4`**
```
Animate this exact illustration as a seamless looping idle animation of a god, 4 seconds long.
Keep the character, pose, face, armor, colors, lighting and art style exactly the same as the image. The camera is completely still: no zoom, no pan, no camera shake.
He holds the leaping pose on the burning ship's prow, breathing, his cape and hair blown by the hot wind. Flames flicker along the fire-feather blade and the burning ships. The fire phoenix behind him spreads and slowly beats its wings, sparks and embers float upward, the sea glows orange.
The character keeps the same pose and does not walk or speak. The face stays steady and fierce, with at most one slow blink.
The last frame must match the first frame so the video loops seamlessly.
No text, no subtitles, no logos, no new objects, no new people, no new creatures.
```

**ท่าไม้ตาย → `zhouyugod-attack.mp4`**
```
Animate this exact illustration as a short, epic god-tier special-attack moment, 3 seconds long, more powerful and spectacular than an ordinary warrior.
Keep the character, face, armor, weapon, the spirit beast, colors and art style exactly the same as the image.
He flings his arm and the burning blade forward; a fan of blazing fire feathers shoots toward the viewer, the phoenix shrieks and swoops down in a wave of flame, the ships explode in fire behind him.
The camera pushes in toward the character during the attack, a brief shockwave shakes the frame, then holds.
End on the character in a strong finishing pose with the energy slowly fading.
No text, no subtitles, no logos, no new people, no new creatures.
```

## 7. ลิโป้เทพ (Lü Bu, God) · ฝ่ายอื่น → `lubugod.jpg`

**ท่ายืน → `lubugod-idle.mp4`**
```
Animate this exact illustration as a seamless looping idle animation of a god, 4 seconds long.
Keep the character, pose, face, armor, colors, lighting and art style exactly the same as the image. The camera is completely still: no zoom, no pan, no camera shake.
The four-armed god sits on the armored warhorse, all four arms holding their weapons steady, breathing heavily. His white mane and long pheasant plumes sway. Purple lightning crackles across the sky and along the halberd blades. The warhorse snorts, its red eyes glow, embers and dust swirl around its hooves.
The character keeps the same pose and does not walk or speak. The face stays steady and fierce, with at most one slow blink.
The last frame must match the first frame so the video loops seamlessly.
No text, no subtitles, no logos, no new objects, no new people, no new creatures.
```

**ท่าไม้ตาย → `lubugod-attack.mp4`**
```
Animate this exact illustration as a short, epic god-tier special-attack moment, 3 seconds long, more powerful and spectacular than an ordinary warrior.
Keep the character, face, armor, weapon, the spirit beast, colors and art style exactly the same as the image.
The warhorse rears up and the god swings all four weapons at once in a whirling storm of strikes toward the viewer, the halberd leading; purple lightning explodes from the blades, the horse lands and the ground cracks open with fire.
The camera pushes in toward the character during the attack, a brief shockwave shakes the frame, then holds.
End on the character in a strong finishing pose with the energy slowly fading.
No text, no subtitles, no logos, no new people, no new creatures.
```

## 8. เตียวเสี้ยนเทพ (Diaochan, God) · ฝ่ายอื่น → `diaochangod.jpg`

**ท่ายืน → `diaochangod-idle.mp4`**
```
Animate this exact illustration as a seamless looping idle animation of a god, 4 seconds long.
Keep the character, pose, face, armor, colors, lighting and art style exactly the same as the image. The camera is completely still: no zoom, no pan, no camera shake.
She stands gracefully, half hiding her face behind the golden war fan, her eyes glowing as she watches the viewer. Her nine white fox tails sway slowly one after another, tipped with purple spirit fire. Purple spirit flames swirl gently around her, red petals drift, the blood moon glows and the shadow of the giant fox behind her breathes.
The character keeps the same pose and does not walk or speak. The face stays steady and fierce, with at most one slow blink.
The last frame must match the first frame so the video loops seamlessly.
No text, no subtitles, no logos, no new objects, no new people, no new creatures.
```

**ท่าไม้ตาย → `diaochangod-attack.mp4`**
```
Animate this exact illustration as a short, epic god-tier special-attack moment, 3 seconds long, more powerful and spectacular than an ordinary warrior.
Keep the character, face, armor, weapon, the spirit beast, colors and art style exactly the same as the image.
She snaps the golden bladed fan open and spins, flinging it toward the viewer; a crescent of purple fox fire slices through the air with red petals, all nine tails flare out and the giant shadow fox behind her lunges forward with glowing eyes.
The camera pushes in toward the character during the attack, a brief shockwave shakes the frame, then holds.
End on the character in a strong finishing pose with the energy slowly fading.
No text, no subtitles, no logos, no new people, no new creatures.
```

## 5a. ซุนกวนเทพ ร่างคุน → `sunquangod-kun.jpg`

**ท่ายืน → `sunquangod-kun-idle.mp4`**
```
Animate this exact illustration as a seamless looping idle animation of a god, 4 seconds long.
Keep the character, pose, face, armor, colors, lighting and art style exactly the same as the image. The camera is completely still: no zoom, no pan, no camera shake.
He stands on the giant whale's back in the stormy sea, breathing, holding the teal water barrier in his raised hand; the water swirls and glows. His beard and hair blow in the wind, the huge teal wave behind him curls and churns, sea spray and foam fly, water drips from his armor. The whale's eye blinks slowly.
The character keeps the same pose and does not walk or speak. The face stays steady and fierce, with at most one slow blink.
The last frame must match the first frame so the video loops seamlessly.
No text, no subtitles, no logos, no new objects, no new people, no new creatures.
```

## 5b. ซุนกวนเทพ ร่างเผิง → `sunquangod-peng.jpg`

**ท่ายืน → `sunquangod-peng-idle.mp4`**
```
Animate this exact illustration as a seamless looping idle animation of a god, 4 seconds long.
Keep the character, pose, face, armor, colors, lighting and art style exactly the same as the image. The camera is completely still: no zoom, no pan, no camera shake.
He holds the diving pose in the stormy sky, his big wings flexing, feathers ruffling in the wind. Red lightning crackles along the sword. The giant storm bird above him slowly beats its wings, lightning flashes in the clouds, loose feathers drift past.
The character keeps the same pose and does not walk or speak. The face stays steady and fierce, with at most one slow blink.
The last frame must match the first frame so the video loops seamlessly.
No text, no subtitles, no logos, no new objects, no new people, no new creatures.
```

## 5c. คลิปแปลงร่าง (ใช้ภาพเริ่มต้นและภาพจบ)

ถ้าเครื่องมือให้ใส่ทั้งภาพแรกและภาพสุดท้ายได้ ให้ใส่ตามที่บอก ถ้าใส่ได้แค่ภาพเดียว ให้แนบภาพแรก

**คุน → เผิง → `sunquangod-to-peng.mp4`** (ภาพแรก `sunquangod-kun.jpg` · ภาพสุดท้าย `sunquangod-peng.jpg`)
```
A 3-second epic transformation of the same god, from the first image to the last image.
The god on the whale's back crouches, the sea erupts around him in a towering column of water; teal scales on his body burst into crimson and teal feathers, two enormous wings tear open from his back, the whale beneath him turns into a giant storm bird of red lightning, and he launches upward into the stormy sky, ending exactly as the last image.
Keep his face, beard, crown and armor design the same throughout. Dramatic lightning flash at the moment of change.
No text, no subtitles, no logos, no new people.
```

**เผิง → คุน → `sunquangod-to-kun.mp4`** (ภาพแรก `sunquangod-peng.jpg` · ภาพสุดท้าย `sunquangod-kun.jpg`)
```
A 3-second epic transformation of the same god, from the first image to the last image.
The god dives from the stormy sky straight down into the sea in a huge splash; his wings fold and dissolve into water, feathers become teal scales, the storm bird above crashes into the waves and rises as a giant whale beneath him, and he stands on its back raising a barrier of water, ending exactly as the last image.
Keep his face, beard, crown and armor design the same throughout. Big wall of water at the moment of change.
No text, no subtitles, no logos, no new people.
```
