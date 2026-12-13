# Prompt ภาพพื้นโต๊ะสำหรับ Gemini

ภาพพื้นหลังของกระดานเกม มีผู้เล่น การ์ด และปุ่มวางทับอยู่ข้างบน ตรงกลางภาพจึงต้อง **เรียบ สีกลมกลืน ไม่มีจุดเด่น** ส่วนรายละเอียดเยอะๆ ให้อยู่ที่ขอบกับมุม

| ไฟล์ | ใช้ที่ | สัดส่วน |
|---|---|---|
| `table-desk.jpg` | กระดานเกมบนคอม | 16:9 |
| `table-phone.jpg` | กระดานเกมบนมือถือ | 9:16 |

ได้รูปแล้ว push ไว้ที่ `public/art/` ตามชื่อไฟล์

**เช็กก่อนส่ง:**
- ตรงกลางภาพต้องค่อนข้างเรียบ ไม่มีของชิ้นใหญ่หรือสีสด
- ไม่มีตัวหนังสือ คน หรือสัตว์
- ถ้ามีตัวอักษรจีนติดมา สั่งแก้ว่า "remove all text and characters"

## 1. กระดานบนคอม → `table-desk.jpg`

```
Original top-down view of an ancient Chinese war-council table for a strategy card game inspired by the Three Kingdoms era.
Scene: a large aged silk campaign map spread flat across a dark carved walnut table, seen exactly from above. The map is hand-painted in faded ink and muted mineral colors: winding rivers, small mountain ranges drawn in traditional Chinese ink-wash style, tiny fortress and city outlines, dotted roads, soft cloud swirls. The silk is warm parchment-tan with gentle creases and worn edges.
Around the edges of the map: the dark lacquered wood frame of the table with carved Chinese key-fret (回纹) border patterns and auspicious cloud carvings in the four corners, a few subtle bronze fittings at the corners.
Composition: the center of the image is calm, low-contrast and fairly empty, so game cards and panels can be placed on top; detail and ornament concentrate toward the edges and corners. Even soft lighting, slight vignette, no strong highlights.
Style: highly detailed digital painting, realistic textures of silk, ink and carved wood, muted earthy palette of tan, umber, walnut brown, faded jade and dull bronze. Not shiny, no glow, no neon, no gold sparkle.
Wide image, aspect ratio 16:9.
No text, no letters, no Chinese characters, no numbers, no labels. No people. No animals or creatures of any kind. No game pieces, no cards, no weapons on the table. No logos, no watermark.
```

## 2. กระดานบนมือถือ → `table-phone.jpg`

```
Original top-down view of an ancient Chinese war-council table for a strategy card game inspired by the Three Kingdoms era.
Scene: a tall aged silk campaign map spread flat across a dark carved walnut table, seen exactly from above. The map is hand-painted in faded ink and muted mineral colors: a winding river running from top to bottom, small mountain ranges in traditional Chinese ink-wash style, tiny fortress outlines, dotted roads, soft cloud swirls. The silk is warm parchment-tan with gentle creases and worn edges.
Along the left and right edges: the dark lacquered wood frame of the table with carved Chinese key-fret (回纹) border patterns, auspicious cloud carvings in the four corners, subtle bronze corner fittings.
Composition: the middle of the image is calm, low-contrast and fairly empty, so game cards and panels can be placed on top; detail concentrates toward the edges and corners. Even soft lighting, slight vignette.
Style: highly detailed digital painting, realistic textures of silk, ink and carved wood, muted earthy palette of tan, umber, walnut brown, faded jade and dull bronze. Not shiny, no glow, no neon, no gold sparkle.
Tall image, aspect ratio 9:16.
No text, no letters, no Chinese characters, no numbers, no labels. No people. No animals or creatures of any kind. No game pieces, no cards, no weapons on the table. No logos, no watermark.
```

## ถ้าผลยังไม่ตรง (สั่งแก้ต่อจากรูปเดิม)

- ตรงกลางรกไป: `Keep everything, but make the center of the map calmer and emptier, with fewer details and lower contrast.`
- สีสดหรือเงาไป: `Make the colors more muted and earthy, remove any shine or glow.`
- มีตัวหนังสือติดมา: `Remove all text, letters and Chinese characters from the image.`
- ไม่ได้มองจากด้านบนตรงๆ: `Show it exactly from directly above, flat, no perspective.`
