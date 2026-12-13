# Prompt ตราก๊กสำหรับ Gemini — แบบรูป 蜀 ตัวที่สอง (1:1)

โครงเหมือนรูป 蜀 ที่เลือกไว้: ตัวอักษรจีนลงยาสีก๊ก ขอบโลหะ ดัดเป็นทรงกลม มีชิ้นโลหะโค้งเสริมรอบๆ จนครบวง
**สิ่งที่เปลี่ยน:** ลายแกะสลักบนชิ้นโลหะ (เดิมเป็นลายก้นหอยทอง) ให้เป็นลายตามก๊ก

| ก๊ก | ตัวอักษร | สีลงยา / โลหะ | ลายแกะบนชิ้นโลหะ |
|---|---|---|---|
| จ๊ก | 蜀 | jade green / gold | ลายดอกท้อ ใบไม้ และเถาวัลย์ |
| วุย | 魏 | icy sapphire blue / silver | ลายเกล็ดหิมะและผลึกน้ำแข็ง |
| ง่อ | 吳 | crimson red / gold | ลายเปลวไฟ |
| อิสระ | 群 | royal purple / gold | ลายสายฟ้าและเมฆ |

## วิธีที่ง่ายที่สุด: แก้จากรูปเดิม

ส่งรูป 蜀 ตัวที่สองเข้า Gemini พร้อมข้อความนี้ (จ๊ก):

```
Keep this image exactly the same: the same character, the same shapes, the same jade and gold, the same layout. Only change the engraved swirl patterns on the gold curved pieces around the character and on the gold outlines, so the engravings become peach blossom flowers, petals, leaves and curling vines. Plain black background, no text.
```

สำหรับก๊กอื่น ส่งรูปเดิมแล้วสั่งเปลี่ยนตัวอักษร สี และลาย เช่น ง่อ:

```
Use this image as the style and layout reference. Make the same kind of round emblem, but with the character "吳" instead, crimson red enamel instead of jade, and the engraved patterns on the gold curved pieces as flames, fire swirls and embers. Plain black background, no other text.
```

## Prompt แบบเต็ม (ถ้าจะเริ่มใหม่)

วิธีใช้: คัดลอกทีละกล่องไปวางใน Gemini ตั้งสัดส่วน **1:1** แล้ว push ไว้ที่ `public/art/` ตามชื่อไฟล์

- พื้นหลังต้องเป็นสีดำล้วน เกมจะลบพื้นดำออก
- ถ้าตัวจีนผิด ให้ขอแก้ว่า "the character must be exactly 蜀" (เปลี่ยนตัวตามก๊ก)

### 1. ก๊กจ๊ก 蜀 → `kingdom-shu.jpg`

```
Original fantasy emblem for a card game inspired by the Chinese Three Kingdoms era.
Design: one large Chinese character "蜀" in bold calligraphy, its strokes curved so the whole character forms a round shape, made of glossy jade green enamel with thick polished gold outlines and a soft emerald magical glow. Several separate curved gold crescent pieces sit around the character along the edge, completing a circle like a broken ring. The gold pieces and outlines are decorated with fine engraved relief patterns of peach blossom flowers, petals, leaves and curling vine shapes (instead of plain swirls).
The character is exactly "蜀" and nothing else.
Style: highly detailed digital painting, luxurious enamel and metal shine, subtle glow and sparks, centered, the emblem filling most of the image.
Plain solid pure black background.
Square image, aspect ratio 1:1.
Only the single character "蜀", no other text, letters or numbers. No animals or creatures of any kind. No people. No logos, no watermark.
```

### 2. ก๊กวุย 魏 → `kingdom-wei.jpg`

```
Original fantasy emblem for a card game inspired by the Chinese Three Kingdoms era.
Design: one large Chinese character "魏" in bold calligraphy, its strokes curved so the whole character forms a round shape, made of glossy icy sapphire blue enamel with thick polished silver outlines and a cold blue magical glow. Several separate curved silver crescent pieces sit around the character along the edge, completing a circle like a broken ring. The silver pieces and outlines are decorated with fine engraved relief patterns of snowflakes, frost crystals and sharp ice shard shapes (instead of plain swirls).
The character is exactly "魏" and nothing else.
Style: highly detailed digital painting, luxurious enamel and metal shine, subtle glow and sparks, centered, the emblem filling most of the image.
Plain solid pure black background.
Square image, aspect ratio 1:1.
Only the single character "魏", no other text, letters or numbers. No animals or creatures of any kind. No people. No logos, no watermark.
```

### 3. ก๊กง่อ 吳 → `kingdom-wu.jpg`

```
Original fantasy emblem for a card game inspired by the Chinese Three Kingdoms era.
Design: one large Chinese character "吳" in bold calligraphy, its strokes curved so the whole character forms a round shape, made of glossy crimson red enamel with thick polished gold outlines and a warm fiery orange magical glow. Several separate curved gold crescent pieces sit around the character along the edge, completing a circle like a broken ring. The gold pieces and outlines are decorated with fine engraved relief patterns of flames, fire swirls and ember shapes (instead of plain swirls).
The character is exactly "吳" and nothing else.
Style: highly detailed digital painting, luxurious enamel and metal shine, subtle glow and sparks, centered, the emblem filling most of the image.
Plain solid pure black background.
Square image, aspect ratio 1:1.
Only the single character "吳", no other text, letters or numbers. No animals or creatures of any kind. No people. No logos, no watermark.
```

### 4. ก๊กอิสระ 群 → `kingdom-qun.jpg`

```
Original fantasy emblem for a card game inspired by the Chinese Three Kingdoms era.
Design: one large Chinese character "群" in bold calligraphy, its strokes curved so the whole character forms a round shape, made of glossy royal purple enamel with thick polished gold outlines and a violet magical glow. Several separate curved gold crescent pieces sit around the character along the edge, completing a circle like a broken ring. The gold pieces and outlines are decorated with fine engraved relief patterns of lightning bolts, zigzag thunder lines and swirling cloud shapes (instead of plain swirls).
The character is exactly "群" and nothing else.
Style: highly detailed digital painting, luxurious enamel and metal shine, subtle glow and sparks, centered, the emblem filling most of the image.
Plain solid pure black background.
Square image, aspect ratio 1:1.
Only the single character "群", no other text, letters or numbers. No animals or creatures of any kind. No people. No logos, no watermark.
```
