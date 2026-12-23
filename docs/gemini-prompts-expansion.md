# Prompt ภาพขุนพลชุดขยาย 63 คน สำหรับ Gemini — สไตล์แฟนตาซี (แนวตั้ง 3:4)

สไตล์และรูปแบบเดียวกับ `gemini-prompts.md` (ชุดหลัก) เพื่อให้ภาพทั้งเกมเข้าชุดกัน สีพลังตามก๊ก: **จ๊ก = เขียวหยก** · **วุย = น้ำเงินน้ำแข็ง** · **ง่อ = แดงเพลิง** · **อิสระ = ม่วง**

สกิลและข้อมูลของแต่ละตัวอยู่ที่ `expansion-generals.md` ข้อ "แนวคิด" ใต้ชื่อบอกว่าภาพสื่อถึงอะไรในตัวละครหรือสกิล

วิธีใช้: คัดลอก prompt ทั้งกล่องไปวางใน Gemini ทีละอัน ตั้งสัดส่วนเป็น 3:4 แนวตั้ง แล้วตั้งชื่อไฟล์ตามที่เขียนไว้

ใส่ภาพเข้าเกม: ส่งไฟล์มาในแชตได้เลย หรือรันเองทีเดียวหลายไฟล์

```bash
python3 scripts/add_portraits.py ~/Downloads/xuchu.png ~/Downloads/machao.jpg
```

สคริปต์จะครอปเป็น 3:4 (เก็บส่วนบนที่เป็นหน้าไว้) ย่อเป็น 600×800 เท่าภาพเดิม บันทึกที่ `public/art/<ชื่อ>.jpg` และเพิ่มชื่อใน `ART_KEYS` ให้เอง ไฟล์ชื่ออื่นใช้ `--as xuchu ไฟล์.png` ส่วน `--missing` บอกว่าใครยังไม่มีภาพ

- ไม่มีสัตว์ทุกชนิด รวมถึงม้า (ม้าเฉียว กองซุนจ้าน ม้าเท้ง ใช้ลายบนเกราะแทน) และช้าง (เบ้งเฮ็ก นางจกหยง)
- ตัวละครคู่ (ไขว่เหลียงและไขว่โอ๊ด · เตียวเจียวและเตียวเหียน · งันเหลียงและบุนทิว) เป็นภาพ 2 คนในรูปเดียว ถ้า Gemini ใส่มาคนเดียว ให้ขอแก้ว่า "show both people side by side"
- ถ้า Gemini ใส่ตัวหนังสือหรือกรอบมาในรูป ให้ขอแก้ว่า "remove all text and the frame"

---

# วุย

## 1. เคาทู (วุย) → `xuchu.jpg`

แนวคิด: ยักษ์องครักษ์ ถอดเกราะเปลือยอก (สกิลถอดเกราะ)

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a towering bare-chested bodyguard giant with a shaved head, a short beard and huge muscular arms covered in scars, his broken blue-steel armor hanging off one shoulder, gripping a massive spiked iron club glowing with icy blue runes. Wild, grinning battle fury.
Background: a dusty battlefield with shattered armor pieces scattered on the ground, bursts of icy blue energy and flying frost.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with icy blue glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 2. เจินจี (วุย) → `zhenji.jpg`

แนวคิด: เทพีแห่งแม่น้ำลั่ว เล่นกับการ์ดตัดสินสีดำ

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: an ethereal beauty with long flowing black hair adorned with silver hairpins, wearing layered pale blue and white silk that ripples like water, gracefully dancing on the surface of a river, glowing blue water ribbons and dark spade-shaped ripples of light circling her. Melancholy, otherworldly gaze.
Background: a misty moonlit river with soft reflections and floating petals, cold blue moonlight.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with icy blue glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 3. งักจิ้น (วุย) → `yuejin.jpg`

แนวคิด: ทหารหน้าตัวเล็กแต่ปีนกำแพงก่อนใคร

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a short but fierce vanguard officer in compact dark blue lamellar armor with a red-plumed helmet, climbing over a fortress battlement with a curved saber raised, icy blue sparks trailing from the blade. Bold, determined shout.
Background: a besieged city wall with siege ladders, smoke and icy blue light bursting over the parapet.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with icy blue glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 4. โจหยิน (วุย) → `caoren.jpg`

แนวคิด: แม่ทัพตั้งรับ ค่ายป้อมปราการ

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a stalwart veteran general with a square jaw and full beard, heavy fortress-like dark blue plate armor and a huge tower shield etched with glowing defensive runes, standing firm with a short sword lowered. Unshakable, stern gaze.
Background: a massive stone fortress gate under siege at dusk, a dome of shimmering icy blue barrier light.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with icy blue glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 5. แฮหัวเอี๋ยน (วุย) → `xiahouyuan.jpg`

แนวคิด: จอมเร่งทัพ สามวันห้าร้อยลี้ ความเร็ว

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a lean lightning-fast general in light blue-and-silver scale armor with a long flowing blue cape, a recurve bow drawn back with an arrow of icy blue light, wind streaks trailing behind him. Sharp, focused gaze.
Background: a mountain pass blurred by speed lines, swirling icy wind and dust.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with icy blue glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 6. ซิหลง (วุย) → `xuhuang.jpg`

แนวคิด: ขวานใหญ่ ทะลวงวงล้อม

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a disciplined broad-shouldered general with a neat beard, dark navy armor with silver trim, swinging an enormous crescent battle axe that leaves an arc of icy blue light. Calm, resolute gaze.
Background: a riverside siege camp with broken palisades, icy blue shockwave cracking the ground.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with icy blue glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 7. โจผี (วุย) → `caopi.jpg`

แนวคิด: ผู้นำ จักรพรรดิองค์แรกแห่งเว่ย กวีเย็นชา

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a cold elegant young emperor in his 30s with a thin mustache, wearing a tall imperial crown with beaded tassels and ornate black, deep blue and gold imperial robes with cloud patterns over armor, holding a bamboo scroll of poetry that glows with icy blue characters of light (no readable text). Proud, icy gaze.
Background: a grand palace throne hall with tall pillars, floating icy blue glyph-like sparks.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with icy blue glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 8. เทียนอุย (วุย) → `dianwei.jpg`

แนวคิด: องครักษ์ทวนคู่ ดาบสองคม พลังมหาศาล

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a massive fearsome bodyguard with a wild beard and dark skin, blood-spattered dark blue armor, wielding twin heavy halberds crossed before him, both crackling with icy blue energy. Ferocious, loyal glare.
Background: a burning camp gate at night, sparks and icy blue flames.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with icy blue glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 9. ซุนฮก (วุย) → `xunyu.jpg`

แนวคิด: ราชเลขาสุภาพ ผู้แนะนำคนเก่ง

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a refined graceful scholar-minister in his 40s with a gentle face and neat beard, elegant layered deep blue and white court robes and a black official cap, holding a jade tablet glowing with soft icy blue light. Wise, serene gaze.
Background: a quiet palace study with scrolls and incense smoke curling into icy blue light.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with icy blue glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 10. เตียวคับ (วุย) → `zhanghe.jpg`

แนวคิด: นักรบพลิ้วไหว รู้จักเปลี่ยนนาย

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: an agile graceful general in sleek dark blue and silver armor with flowing ribbons, spinning a pair of hooked claw blades, afterimages of his movement shimmering in icy blue. Confident, clever smirk.
Background: a rocky mountain road with falling stones and swirling blue mist.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with icy blue glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 11. เตงงาย (วุย) → `dengai.jpg`

แนวคิด: ลอบข้ามภูเขาอิมเป๋ง ห่อตัวกลิ้งลงหน้าผา

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a rugged weathered general wrapped in a heavy felt cloak over dark blue armor, sliding down a steep snowy cliff with a spear in hand, icy blue trails behind him. Daring, determined gaze.
Background: treacherous snow-covered mountain cliffs, icy wind and blue moonlight.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with icy blue glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 12. อองกี๋ (วุย) → `wangji.jpg`

แนวคิด: นักวางแผนรอบคอบ อ่านใจข้าศึก

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a thoughtful middle-aged strategist with sharp eyes and a trimmed beard, in dark blue scholar armor, studying a glowing tactical map of light floating before him, icy blue lines tracing enemy movements. Calm, perceptive gaze.
Background: a night command tent with lanterns, icy blue holographic-like map glow.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with icy blue glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 13. ไขว่เหลียงและไขว่โอ๊ด (วุย) → `kuai.jpg`

แนวคิด: สองพี่น้องที่ปรึกษา (ภาพคู่)

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: two scholar brothers standing side by side in matching deep blue and grey robes, the elder with a long beard holding a scroll, the younger with a short beard holding a brush, a circle of icy blue light connecting them. Shrewd, composed expressions.
Background: a riverside city of Xiangyang in evening haze, soft icy blue sparks.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with icy blue glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 14. เฮ็กเจียว (วุย) → `haozhao.jpg`

แนวคิด: ผู้ป้องกันป้อมตันฉาง

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a grim defensive general on top of a small fortress wall, heavy dark blue armor, holding a crossbow while defenders behind him fire arrows of icy blue light. Stubborn, steady gaze.
Background: a small mountain fortress under siege with smoke and falling arrows, icy blue glow.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with icy blue glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 15. บู๊ขิวเขียม (วุย) → `guanqiujian.jpg`

แนวคิด: แม่ทัพชายแดนภักดีต่อตระกูลโจ

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a stern frontier general with a thick moustache, fur-lined dark blue armor and a long-handled glaive, standing beside a torn blue banner. Loyal, defiant gaze.
Background: a cold northern frontier with snow and burning watchtowers, icy blue embers.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with icy blue glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

---

# จ๊ก

## 16. ม้าเฉียว (จ๊ก) → `machao.jpg`

แนวคิด: อัศวินซีเหลียง เกราะสิงห์เงิน (ไม่มีม้าในภาพ)

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a dashing young general with fierce eyes, ornate white-silver armor with lion-motif shoulder plates (sculpted metal only), a white plumed helmet and a long spear glowing with emerald light, cape billowing. Vengeful, intense gaze.
Background: a windswept western desert battlefield, swirling sand and emerald energy.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with emerald glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 17. หวงเยว่อิง (จ๊ก) → `huangyueying.jpg`

แนวคิด: นักประดิษฐ์ อุปกรณ์กลไก

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a clever young inventor woman with braided hair and goggles pushed up on her head, practical green and brown robes with brass gears and tools, holding a glowing mechanical device with emerald light. Bright, intelligent smile.
Background: a workshop full of wooden gears, blueprints and floating emerald sparks.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with emerald glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 18. กำฮูหยิน (จ๊ก) → `ladygan.jpg`

แนวคิด: มารดาผู้อ่อนโยน ปกป้องราชบุตร

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a gentle graceful noblewoman with porcelain skin and hair in a soft bun with jade ornaments, in flowing cream and jade-green silk, cradling a glowing emerald orb of healing light close to her chest. Tender, protective expression.
Background: a war-torn village at dusk with soft emerald light and drifting petals.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with emerald glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 19. ฮองตง (จ๊ก) → `huangzhong.jpg`

แนวคิด: แม่ทัพชราธนูแม่น

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a powerful elderly general with a long white beard and white eyebrows, muscular despite his age, green and gold armor, drawing a huge bow with an arrow of blazing emerald light. Proud, fearless gaze.
Background: a mountain peak battlefield at sunset, emerald wind streaks.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with emerald glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 20. อุยเอี๋ยน (จ๊ก) → `weiyan.jpg`

แนวคิด: นักรบหยิ่งทะนง กระดูกกบฏ

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a fierce scarred general with dark red face paint, spiky hair and a sinister grin, rugged dark green armor with bone-like spikes, gripping a heavy broadsword dripping with dark emerald flame. Arrogant, rebellious glare.
Background: a narrow mountain valley trail at night with emerald fire.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with emerald glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 21. เบ้งเฮ็ก (จ๊ก) → `menghuo.jpg`

แนวคิด: ราชาชนเผ่าใต้ เจ็ดจับเจ็ดปล่อย

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a massive southern tribal king with bronze skin, tribal tattoos and a feathered headdress, wearing leaf-and-bronze armor and broken chains hanging from his wrists, holding a huge bronze-headed mace glowing with emerald light. Defiant, untamed roar.
Background: a steaming southern jungle with vines and emerald will-o-wisps.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with emerald glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 22. นางจกหยง (จ๊ก) → `zhurong.jpg`

แนวคิด: ราชินีนักรบใต้ มีดบิน

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a fierce tribal warrior queen with bronze skin, red-and-green war paint and long braided hair, wearing bronze and leather armor, throwing flying daggers that trail emerald-and-orange fire. Bold, wild smile.
Background: a fiery southern jungle battlefield with flames and emerald sparks.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with emerald glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 23. บังทอง (จ๊ก) → `pangtong.jpg`

แนวคิด: หงส์ดรุณ ผู้วางแผนห่วงโซ่

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a plain-faced unkempt strategist with bushy eyebrows and a scraggly beard, wearing a slightly shabby green Taoist robe, holding a glowing chain of emerald light linking burning ships in the distance. Shrewd, crooked smile.
Background: a river at night with chained warships and drifting emerald embers.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with emerald glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 24. เล่าเสี้ยน (จ๊ก) → `liushan.jpg`

แนวคิด: จักรพรรดิหนุ่มขี้เกียจแต่โชคดี

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a soft chubby young emperor with a carefree smile, lavish green and gold imperial robes and a beaded crown, lounging on a throne holding a cup of wine, gentle emerald light and floating peach petals around him. Easygoing, cheerful expression.
Background: an opulent palace garden with lanterns and soft emerald glow.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with emerald glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 25. เกียงอุย (จ๊ก) → `jiangwei.jpg`

แนวคิด: ศิษย์จูกัดเหลียง ทั้งบู๊และบุ๋น

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a handsome determined young general in green and silver armor with a white feather-trim cape, holding a spear in one hand and a glowing feather fan tucked at his belt, eight-trigram light circle behind him. Resolute, burning gaze.
Background: a northern mountain battlefield at dusk, emerald trigram light and wind.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with emerald glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 26. เงียมหงัน (จ๊ก) → `yanyan.jpg`

แนวคิด: แม่ทัพชราไม่ยอมจำนน

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a proud elderly general with a long grey beard, bound by ropes that are snapping apart, battered green armor, a broken sword in hand surrounded by emerald flames. Unbowed, defiant glare.
Background: a captured fortress courtyard with torn banners and emerald fire.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with emerald glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 27. อองเป๋ง (จ๊ก) → `wangping.jpg`

แนวคิด: แม่ทัพรอบคอบ เตือนแล้วไม่ฟัง

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a grounded practical general with a weathered face, simple sturdy green armor and a round shield, pointing to the high ground with a spear as emerald light marks the path. Wary, wise gaze.
Background: a hilltop camp at Jieting with mist and emerald light markers.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with emerald glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 28. ตันโต๋ (จ๊ก) → `chendao.jpg`

แนวคิด: องครักษ์ทหารขาว ปกป้องคนข้าง ๆ

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a silent loyal guard captain in white armor with green trim and a white-plumed helmet, holding a tall shield forward, a protective emerald barrier extending to his sides. Steady, watchful gaze.
Background: a palace courtyard with white-armored soldiers in rank, emerald glow.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with emerald glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 29. จูกัดเจี๋ยม (จ๊ก) → `zhugezhan.jpg`

แนวคิด: บุตรจูกัดเหลียง สละชีพ

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a young noble general resembling a young strategist, in green and gold armor with a scholar cap under his helmet, raising a sword in a final heroic charge surrounded by blazing emerald light. Sorrowful but brave gaze.
Background: a burning mountain pass at Mianzhu, falling embers and emerald glow.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with emerald glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

---

# ง่อ

## 30. ลิบอง (ง่อ) → `lvmeng.jpg`

แนวคิด: จากทหารบ้านสู่แม่ทัพ ห่มขาวข้ามแม่น้ำ

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a cunning general disguised in a white merchant cloak thrown over red-and-gold armor, a book tucked in his belt, drawing a sword that glows with crimson fire. Sly, confident smile.
Background: a river at dawn with white-sailed boats and drifting crimson embers.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with crimson fire glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 31. อุยกาย (ง่อ) → `huanggai.jpg`

แนวคิด: แม่ทัพเฒ่า แผนทุกข์กาย เรือไฟ

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a weathered elderly general with a white beard and whip scars on his back, wearing battered red armor, holding a flaming torch aloft with fire ships burning behind him. Grim, self-sacrificing resolve.
Background: a burning river fleet at night with roaring crimson flames.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with crimson fire glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 32. ไต้เกี้ยว (ง่อ) → `daqiao.jpg`

แนวคิด: สาวงามผู้อ่อนโยน ชงชา

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a gentle elegant beauty with long hair and a red flower hairpin, flowing red and pink silk, pouring tea that steams with warm crimson-gold light. Kind, soft smile.
Background: a willow bridge over a lotus pond at sunset with drifting petals and warm glow.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with crimson fire glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 33. เสียวเกี้ยว (ง่อ) → `xiaoqiao.jpg`

แนวคิด: สาวงามผู้เล่นพิณ ร่าเริง

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a lively playful young beauty with twin hair buns and red ribbons, vivid red and orange silk, playing a zither as glowing crimson music notes (abstract light, no symbols) swirl around her. Mischievous smile.
Background: a moonlit lakeside pavilion with lanterns and floating sparks.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with crimson fire glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 34. โลซก (ง่อ) → `lusu.jpg`

แนวคิด: ทูตสันติ ใจกว้าง

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a broad-faced generous statesman with a full beard, wearing red and gold diplomatic robes, holding out an open hand with a glowing crimson-gold token of alliance. Warm, honest smile.
Background: a riverside meeting hall with banners of two allied armies and warm crimson light.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with crimson fire glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 35. ซุนเกี๋ยน (ง่อ) → `sunjian.jpg`

แนวคิด: พยัคฆ์กังตั๋ง ผ้าโพกหัวแดง ตราหยก

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a fierce charismatic warlord with a strong jaw and short beard, wearing a red headscarf and red-gold armor, holding a sword in one hand and a glowing jade imperial seal in the other. Bold, heroic gaze.
Background: a burning ruined capital at night, crimson flames and jade light.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with crimson fire glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 36. เตียวเจียวและเตียวเหียน (ง่อ) → `zhangzhao.jpg`

แนวคิด: สองขุนนางฝ่ายใน (ภาพคู่)

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: two senior civil ministers standing together, an elderly stern one with a long white beard holding a staff and a younger one with a black beard holding a writing brush, both in red and black court robes, a circle of crimson light behind them. Dignified, cautious expressions.
Background: a palace council hall with scrolls and warm crimson lamplight.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with crimson fire glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 37. จิวท่าย (ง่อ) → `zhoutai.jpg`

แนวคิด: องครักษ์แผลเต็มตัว ทนทาน

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a stoic bodyguard warrior with his upper body covered in countless battle scars, torn red armor on one shoulder, holding a heavy saber and standing firm as crimson fire rages around him. Unbreakable, silent gaze.
Background: a burning riverbank battle at night, flames and crimson sparks.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with crimson fire glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 38. ไทสูจู้ (ง่อ) → `taishici.jpg`

แนวคิด: นักรบกตัญญู ท้าดวล ทวนคู่

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a heroic tall warrior with a short beard and headband, red and black armor, wielding twin short spears in a dueling stance, crimson energy clashing around him. Honorable, eager gaze.
Background: a hilltop duel ground at dawn with crimson wind and dust.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with crimson fire glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 39. เตงฮอง (ง่อ) → `dingfeng.jpg`

แนวคิด: ดาบสั้นฝ่าหิมะ

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a gritty veteran warrior who has thrown off his armor, wearing only a red padded tunic, charging through snow with a short sword glowing crimson hot. Fearless, battle-hardened grin.
Background: a snowy lakeside battlefield with falling snow and crimson glowing embers.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with crimson fire glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 40. ซุนเซ็ก (ง่อ) → `sunce.jpg`

แนวคิด: เจ้าน้อยแห่งกังตั๋ง ผู้นำหนุ่ม

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a dashing charismatic young conqueror with a bright confident grin, red-gold armor with a flowing red cape, holding a long spear blazing with crimson flame. Energetic, fearless gaze.
Background: a coastal battlefield at sunset with crashing waves and crimson fire.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with crimson fire glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 41. ลกเจ๊ก (ง่อ) → `luji.jpg`

แนวคิด: นักปราชญ์ดูดาว กตัญญู

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a gentle young scholar in red and cream robes, holding an orange in one hand and pointing to glowing constellations in the sky with the other, crimson starlight around him. Thoughtful, kind gaze.
Background: a night sky full of stars over a quiet courtyard with an armillary sphere.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with crimson fire glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 42. ซุนเหลียง (ง่อ) → `sunliang.jpg`

แนวคิด: จักรพรรดิเด็กฉลาด สืบคดี

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a sharp-eyed boy emperor around 14 years old, in oversized red and gold imperial robes and a small crown, holding up a small crimson-glowing jade token as evidence, studying it closely. Clever, observant expression.
Background: a palace hall with scrolls and crimson lantern light.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with crimson fire glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 43. จิวเฟย (ง่อ) → `zhoufei.jpg`

แนวคิด: บุตรีจิวยี่ นักพิณ มรดกไฟผาแดง

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: an elegant young woman with long hair tied with a red ribbon, red and white silk robes, playing a guqin zither while crimson flames dance from the strings. Graceful, composed expression.
Background: a cliffside pavilion overlooking a river at night with drifting crimson embers.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with crimson fire glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 44. ลกข้อง (ง่อ) → `lukang.jpg`

แนวคิด: แม่ทัพหนุ่มสืบทอดลกซุน มิตรในศัตรู

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a calm refined young general in red and silver armor, holding a sword sheathed and offering a glowing medicine vial with his other hand, crimson fire subdued around him. Noble, composed gaze.
Background: a frontier river border with two camps facing each other, soft crimson glow.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with crimson fire glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

---

# อิสระ

## 45. ฮัวหยง (อิสระ) → `huaxiong.jpg`

แนวคิด: ยักษ์เฝ้าด่าน ดาบสองคม

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a giant imposing warrior with a thick beard and fierce scowl, heavy dark armor with violet runes, holding a huge broad saber dripping with violet energy. Overconfident, menacing glare.
Background: a massive mountain fortress gate (Sishui Pass) with violet storm clouds.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with violet glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 46. กองซุนจ้าน (อิสระ) → `gongsunzan.jpg`

แนวคิด: แม่ทัพทหารม้าขาว (ไม่มีม้าในภาพ)

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a proud northern general in gleaming white armor with violet trim and a white cape, holding a long spear, white-armored soldiers in formation behind him. Proud, stern gaze.
Background: a northern plain with a fortified watchtower, violet aurora sky.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with violet glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 47. พัวฮอง (อิสระ) → `panfeng.jpg`

แนวคิด: แม่ทัพขวานใหญ่

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a burly boastful warrior with a bushy beard, dark armor with violet runes, swinging a giant battle axe that trails violet energy. Boisterous, bold grin.
Background: a battlefield before a mountain pass, violet dust and sparks.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with violet glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 48. เตียวก๊ก (อิสระ) → `zhangjiao.jpg`

แนวคิด: หัวหน้าโจรโพกผ้าเหลือง หมอผีเรียกสายฟ้า

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a mystical cult leader with a long grey beard and a yellow headscarf, ragged yellow and violet Taoist robes, raising a staff as violet lightning strikes from the sky. Fanatical, glowing eyes.
Background: a stormy sky over a crowd of yellow-turbaned followers, violet lightning.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with violet glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 49. กาเซี่ยง (อิสระ) → `jiaxu.jpg`

แนวคิด: ที่ปรึกษาเจ้าเล่ห์ เอาตัวรอดเก่ง

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a thin cunning old strategist with a narrow face and a long thin beard, dark violet and black robes, hidden in shadow with a faint smile, violet poisonous smoke curling from his sleeve. Sinister, knowing gaze.
Background: a dark candlelit room with violet smoke and shadows.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with violet glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 50. บังเต๊ก (อิสระ) → `pangde.jpg`

แนวคิด: แบกโลงศพออกรบ

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a fearless rugged general with a thick beard, dark armor with violet runes, a wooden coffin strapped to his back, gripping a heavy saber. Defiant, death-defying glare.
Background: a flooded battlefield with rising water and violet storm light.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with violet glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 51. งันเหลียงและบุนทิว (อิสระ) → `yanliang.jpg`

แนวคิด: สองขุนพลคู่หู (ภาพคู่)

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: two powerful warriors standing back to back, one with a red face holding a long saber, the other with a dark face holding a heavy spear, both in dark armor with violet runes, violet energy swirling between them. Fierce, aggressive expressions.
Background: a riverside battlefield at dusk with violet fire.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with violet glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 52. ไช่เหวินจี (อิสระ) → `caiwenji.jpg`

แนวคิด: กวีหญิง พิณสิบแปดท่อน

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a sorrowful elegant poetess with long hair partly covered by a fur-trimmed northern hood, violet and white robes, playing a long zither as violet melodic light flows out. Wistful, melancholic gaze.
Background: a vast northern grassland at twilight with drifting snow and violet light.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with violet glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 53. ขงหยง (อิสระ) → `kongrong.jpg`

แนวคิด: นักปราชญ์วาจาคม แบ่งสาลี่

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a witty dignified scholar in his 50s with a neat beard, refined violet and white scholar robes, holding a glowing pear in one hand and a folding fan in the other. Clever, amused smile.
Background: a scholarly hall with bookshelves and soft violet light.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with violet glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 54. นางเจ๋าสี (อิสระ) → `ladyzou.jpg`

แนวคิด: หญิงงามผู้นำภัย

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: an alluring widow with dark eyes and elaborate hair ornaments, deep violet and black silk robes, holding a lantern that casts long violet shadows. Mysterious, seductive smile.
Background: a dim lantern-lit mansion at night with violet shadows.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with violet glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 55. ม้าเท้ง (อิสระ) → `mateng.jpg`

แนวคิด: ขุนศึกตะวันตก ราชโองการในเข็มขัด (ไม่มีม้าในภาพ)

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a stern western warlord with a thick beard and weathered face, fur-lined dark armor with violet runes, holding a spear, a hidden silk edict glowing violet at his belt. Loyal, resolute gaze.
Background: a western desert frontier with sandstorm and violet sunset.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with violet glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 56. กี๋เหลง (อิสระ) → `jiling.jpg`

แนวคิด: ทวนสามแฉก

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a heavy brutish general in dark armor with violet runes, wielding a huge three-pointed trident-halberd crackling with violet energy. Brutal, aggressive stance.
Background: a battlefield camp with violet torches and smoke.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with violet glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 57. เดนห้อง (อิสระ) → `tianfeng.jpg`

แนวคิด: ที่ปรึกษาตรงไปตรงมา ถูกจำคุก

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: an upright stern strategist in plain violet robes, standing in a prison cell with broken shackles, holding a scroll and looking at the sky with foresight, violet light streaming through the bars. Honest, sorrowful gaze.
Background: a stone prison cell with moonlight through the bars, violet light.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with violet glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 58. อิ๋วกิ๊ด (อิสระ) → `yuji.jpg`

แนวคิด: นักพรตวิญญาณหลอกหลอน

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a ghostly old Taoist hermit with a long white beard and translucent edges, white and violet ragged robes, holding a gourd of glowing holy water, faint violet spirit wisps around him. Eerie, serene gaze.
Background: a misty haunted forest at night with violet ghost lights.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with violet glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 59. จอเจ๋า (อิสระ) → `zuoci.jpg`

แนวคิด: นักเวทแปลงกาย หายตัว

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a mischievous immortal magician with a long beard and one eye closed, patched violet Taoist robes, splitting into several translucent copies of himself, violet magic smoke swirling. Playful, knowing grin.
Background: a banquet hall dissolving into violet smoke and floating sparks.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with violet glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 60. เขาฮิว (อิสระ) → `xuyou.jpg`

แนวคิด: ผู้แปรพักตร์ เปิดโปงคลังเสบียง

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a sly opportunistic advisor with a thin moustache and greedy eyes, rich violet and gold robes, pointing at a glowing map that reveals a hidden supply depot. Smug, scheming smile.
Background: a night camp with a burning supply depot in the distance, violet glow.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with violet glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 61. โลติด (อิสระ) → `luzhi.jpg`

แนวคิด: อาจารย์ใหญ่ แม่ทัพปราชญ์

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a dignified tall scholar-general with a long grey beard, violet and white robes over light armor, holding a book in one hand and a sword in the other, violet light of wisdom around him. Wise, authoritative gaze.
Background: an academy courtyard with students in the distance, violet light.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with violet glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 62. อ้วนสุด (อิสระ) → `yuanshu.jpg`

แนวคิด: จักรพรรดิปลอม ฟุ่มเฟือย ตราหยก

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a vain arrogant warlord with a sneer and a waxed mustache, wearing an over-ornate fake imperial crown and gaudy violet and gold robes, clutching a glowing jade imperial seal possessively. Greedy, self-important gaze.
Background: a lavish but crumbling palace with gold and violet light.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with violet glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```

## 63. เตียวสิ้ว (อิสระ) → `zhangxiu.jpg`

แนวคิด: แม่ทัพซุ่มโจมตียามค่ำ

```
Original epic fantasy character art for a card game, inspired by the Chinese Three Kingdoms era but reimagined as high fantasy.
Subject: a calculating general in dark armor with violet runes, half hidden in shadow, holding a spear ready for ambush, violet light flickering in his eyes. Cunning, watchful gaze.
Background: a dark night camp ambush with fire and violet smoke.
Style: highly detailed digital painting, dramatic cinematic lighting with strong rim light, rich saturated colors with violet glowing magical effects, heroic low-angle composition.
Half-body portrait, centered, head in the upper third, a little space above the head. Vertical portrait image, aspect ratio 3:4.
No animals or creatures of any kind (no dragons, tigers, bears, horses, elephants, birds). Only the characters, magical effects and the battlefield. No text, no letters, no logos, no frame, no border, no watermark.
```
