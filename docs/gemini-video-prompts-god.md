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
5. ตั้งชื่อตามที่ระบุ แล้ว push ไว้ที่ `public/art/video-gods/`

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

## 5. ซุนกวนเทพ (Sun Quan, God) · ง่อ

มี 2 ร่าง ใช้รูปคนละรูป · ดูหัวข้อ **5a–5c** ท้ายไฟล์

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

## 5a. ซุนกวนเทพ ร่างคุน 🐋 (ร่างหลัก) → แนบ `sunquangod.jpg`

**ท่ายืน → `sunquangod-idle.mp4`**
```
Animate this exact illustration as a seamless looping idle animation of a god, 4 seconds long.
Keep the character, pose, face, armor, colors, lighting and art style exactly the same as the image. The camera is completely still: no zoom, no pan, no camera shake.
The bearded sea god sits astride the giant whale in the stormy sea, breathing slowly, the golden sword lowered in his right hand. His raised left hand holds a glowing teal whirl of water that spins slowly and sparkles. His long dark-red hair and beard blow in the wind, water keeps streaming off his scale armor and the whale's back. The huge teal wave behind him curls and churns, sea spray and foam fly, faint lightning flickers in the dark clouds. The whale's red eye blinks once, its body rises and sinks gently with the waves.
The character keeps the same pose and does not walk or speak. The face stays steady and fierce, with at most one slow blink.
The last frame must match the first frame so the video loops seamlessly.
No text, no subtitles, no logos, no new objects, no new people, no new creatures.
```

**ท่าไม้ตาย → `sunquangod-attack.mp4`**
```
Animate this exact illustration as a short, epic god-tier special-attack moment, 3 seconds long, more powerful and spectacular than an ordinary warrior.
Keep the character, face, armor, sword, the whale, colors and art style exactly the same as the image.
He thrusts his left hand forward: the teal water whirl explodes into a giant spiralling wave that crashes toward the viewer, the whale surges up under him and slams its tail, the huge wave behind him breaks over the scene, and he swings the golden sword down through the wall of water with a flash of lightning.
The camera pushes in toward the character during the attack, a brief shockwave shakes the frame, then holds.
End on the character back on the whale in a strong finishing pose, the water calming and the glow slowly fading.
No text, no subtitles, no logos, no new people, no new creatures.
```

## 5b. ซุนกวนเทพ ร่างเผิง 🦅 → แนบ `sunquangod-peng.jpg`

**ท่ายืน → `sunquangod-peng-idle.mp4`**
```
Animate this exact illustration as a seamless looping idle animation of a god, 4 seconds long.
Keep the character, pose, face, armor, colors, lighting and art style exactly the same as the image. The camera is completely still: no zoom, no pan, no camera shake.
The winged god hovers in the stormy sky above the sea, holding the golden sword low across his body, his great crimson-and-teal wings beating slowly, feathers ruffling in the wind. Red lightning crackles along the sword blade and his clawed hand. The giant crimson storm eagle above him slowly beats its wings, red lightning branches through the clouds, loose feathers and sparks drift past, his hair, beard and torn cape whip in the wind.
The character keeps the same pose and does not walk or speak. The face stays steady and fierce, with at most one slow blink.
The last frame must match the first frame so the video loops seamlessly.
No text, no subtitles, no logos, no new objects, no new people, no new creatures.
```

**ท่าไม้ตาย → `sunquangod-peng-attack.mp4`**
```
Animate this exact illustration as a short, epic god-tier special-attack moment, 3 seconds long, more powerful and spectacular than an ordinary warrior.
Keep the character, face, armor, sword, wings, the storm eagle, colors and art style exactly the same as the image.
He beats his wings once and dives at the viewer at blinding speed, slashing the golden sword in a wide arc of red lightning; the storm eagle screams and dives beside him, a storm of razor feathers and lightning bolts blasts outward.
The camera pushes in toward the character during the attack, a brief shockwave shakes the frame, then holds.
End on the character hovering again in a strong finishing pose, wings spread, the lightning slowly fading.
No text, no subtitles, no logos, no new people, no new creatures.
```

## 5c. คลิปแปลงร่าง (ใช้ภาพแรกและภาพสุดท้าย)

ถ้าเครื่องมือใส่ได้ทั้งภาพแรกและภาพสุดท้าย ให้ใส่ตามที่บอก ถ้าใส่ได้ภาพเดียว ให้แนบภาพแรก

**คุน → เผิง → `sunquangod-to-peng.mp4`** (ภาพแรก `sunquangod.jpg` · ภาพสุดท้าย `sunquangod-peng.jpg`)
```
A 3-second epic transformation of the same god, from the first image to the last image.
The god riding the whale raises his sword; the sea erupts around him in a towering column of water and red lightning. The teal scales on his arms and chest burst into crimson-and-teal feathers, two enormous feathered wings tear open from his back, the whale beneath him dives and rises again from the spray as a giant crimson storm eagle, and he launches upward into the stormy sky, ending exactly as the last image.
Keep his face, beard, horned crown, armor and golden sword the same throughout. Bright lightning flash at the moment of change.
No text, no subtitles, no logos, no new people.
```

**เผิง → คุน → `sunquangod-to-kun.mp4`** (ภาพแรก `sunquangod-peng.jpg` · ภาพสุดท้าย `sunquangod.jpg`)
```
A 3-second epic transformation of the same god, from the first image to the last image.
The winged god dives from the stormy sky straight into the sea in a huge splash; his wings fold and melt into water, the feathers turn back into teal scales, the storm eagle above crashes into the waves and surfaces as a giant whale beneath him, and he lands astride its back, raising his left hand as a teal whirl of water forms, ending exactly as the last image.
Keep his face, beard, horned crown, armor and golden sword the same throughout. A great wall of water at the moment of change.
No text, no subtitles, no logos, no new people.
```

## 9. เตียวหยุนเทพ (Zhao Yun, God) · จ๊ก → `zhaoyungod.jpg`

**ท่ายืน → `zhaoyungod-idle.mp4`**
```
Animate this exact illustration as a seamless looping idle animation of a god, 4 seconds long.
Keep the character, pose, face, armor, colors, lighting and art style exactly the same as the image. The camera is completely still: no zoom, no pan, no camera shake.
He holds the low crouch, his right hand holding the long spear behind him with its glowing blade pointing to the upper left, his huge white dragon claw planted on the ground in front, breathing slowly like a predator about to strike; the claw's fingers flex very slightly. His long white hair, blue ribbon and torn white cape stream in an icy wind. Pale blue energy flickers along the spear blade, and blue light pulses from under the claw and flows along the curved trail on the right. His eyes and the eyes of the dragon-face shoulder guard glow softly. The great white dragon coiled behind him slowly undulates and breathes, blue light glowing in its open jaws, its whiskers floating. Cold mist rolls over the rubble and small shards and sparks drift through the air.
The character keeps the same pose and does not walk or speak. The face stays steady and calm, with at most one slow blink.
The last frame must match the first frame so the video loops seamlessly.
No text, no subtitles, no logos, no new objects, no new people, no new creatures.
```

**ท่าไม้ตาย → `zhaoyungod-attack.mp4`**
```
Animate this exact illustration as a short, epic god-tier special-attack moment, 3 seconds long, more powerful and spectacular than an ordinary warrior.
Keep the character, face, horns, tail, armor, spear, the spirit dragon, colors and art style exactly the same as the image. He keeps exactly two arms and one spear, which stays one straight, rigid, unbroken weapon.
His blue eyes flare and his dragon claw digs into the ground, cracking it open with blue-white light. He springs up from the crouch and swings the long spear from behind his back in one huge, lightning-fast arc over his shoulder, slashing the glowing blade down toward the viewer; the trail of blue-white light grows into a giant crescent of energy. The great white dragon uncoils, roars and dives forward over his shoulder together with the slash, blasting blue-white light from its jaws, frozen shards, rubble and broken arrows exploding outward.
The camera pushes in toward the character during the attack, a brief shockwave shakes the frame, then holds.
End on the character in a strong low finishing pose, the spear blade held forward, with the energy slowly fading.
No text, no subtitles, no logos, no new people, no new creatures.
```

## 10. จูกัดเหลียงเทพ (Zhuge Liang, God) · จ๊ก → `zhugelianggod.jpg`

**ท่ายืน → `zhugelianggod-idle.mp4`**
```
Animate this exact illustration as a seamless looping idle animation of a god, 4 seconds long.
Keep the character, pose, face, robes, colors, lighting and art style exactly the same as the image. The camera is completely still: no zoom, no pan, no camera shake.
He hovers in mid-air, rising and sinking very slightly, one knee raised, his left hand held up with two fingers pointing to the sky, his right hand holding the white feather fan in front of him; the fan sways gently. His two great white crane wings with black-tipped feathers beat very slowly and softly. His long black hair, robes and pale-blue sashes stream in a gentle wind. The ribbon of blue-white wind flows in a circle around his body. The golden eight-trigram wheel behind him turns very slowly. The lanterns bob gently in place, the blue-white star flames inside them flickering, and small pulses of light run along the golden lines that join them. The spirit crane of starlight above him slowly moves its wings and glimmers. A few white feathers drift down, stars twinkle, mist rolls through the gorge below.
The character keeps the same pose and does not walk or speak. The face stays steady and calm, with at most one slow blink.
The last frame must match the first frame so the video loops seamlessly.
No text, no subtitles, no logos, no new objects, no new people, no new creatures.
```

**ท่าไม้ตาย → `zhugelianggod-attack.mp4`**
```
Animate this exact illustration as a short, epic god-tier special-attack moment, 3 seconds long, more powerful and spectacular than an ordinary sage.
Keep the character, face, crown, wings, robes, the fan, the lanterns, the spirit crane, colors and art style exactly the same as the image. He keeps exactly two arms, two wings and one feather fan, which stays whole.
His eyes flash with starlight and the lanterns flare one after another, the golden lines between them blazing. He pulls the fan back across his chest, his wings snapping wide open, then sweeps it forward toward the viewer in one fast, elegant stroke: a colossal spiral gale of blue-white wind, stardust and razor-sharp white feathers bursts out at the viewer. The eight-trigram wheel spins fast and erupts in golden light, beams of starlight fall from the sky, and the great spirit crane spreads its wings, cries out and dives forward over his shoulder together with the gale.
The camera pushes in toward the character during the attack, a brief shockwave shakes the frame, then holds.
End on the character hovering in a calm, commanding pose, the fan held out in front of him, wings spread, feathers and stardust slowly settling.
No text, no subtitles, no logos, no new people, no new creatures.
```
