# Prompt สร้างภาพด้วย AI — ชุดพื้นฐาน (44 ภาพ)

Prompt ทั้งหมดเป็นภาษาอังกฤษ เพราะ AI วาดภาพส่วนใหญ่เข้าใจภาษาอังกฤษดีที่สุด วาง **สไตล์ร่วม** ก่อน แล้วตามด้วย prompt ของแต่ละรายการ
ใช้สไตล์เดียวกันทุกภาพ ภาพทั้งชุดจะได้ดูเข้ากัน

## สไตล์ร่วม (วางก่อนทุก prompt)

```
Original illustration for a card game set in the Chinese Three Kingdoms era (around 200 AD).
Painterly digital art, in the spirit of traditional Chinese ink-and-color painting: ink linework,
muted earthy colors with a few strong accents, soft paper texture, dramatic but clean lighting.
Historically inspired Han dynasty clothing and armor. Single subject, clear silhouette,
simple misty background. No text, no letters, no logos, no frame, no watermark.
```

**Negative prompt** (ถ้า AI รองรับ):
```
text, letters, calligraphy, watermark, logo, signature, frame, border, modern objects,
anime style, chibi, 3d render, photorealistic, extra fingers, deformed hands, copy of existing game art
```

> ⚠️ อย่าใส่คำว่า "in the style of Sanguosha", "Dynasty Warriors" หรือชื่อเกม/ศิลปินใดๆ
> ภาพต้องเป็นงานต้นฉบับของเราเอง

---

## ขุนพล (20) — สัดส่วน 3:4 ครึ่งตัวขึ้นไป · บันทึกเป็น `public/portraits/<key>.jpg`

สีพื้นหลังตามก๊ก: **จ๊ก = เขียวอ่อน** · **วุย = น้ำเงินเย็น** · **ง่อ = แดงอุ่น** · **อิสระ = เทาอมเหลือง**

### Shu (จ๊ก)
| key | ชื่อ | Prompt |
|---|---|---|
| `liubei` | เล่าปี่ | Benevolent warlord in his 40s, kind but determined eyes, thin mustache, golden crown-cap, cream robe with green trim, holding a pair of twin swords at rest, soft green misty background |
| `guanyu` | กวนอู | Towering general with a deep red face, very long flowing black beard, green hooded headscarf and green armored robe, holding a crescent-blade glaive upright, calm stern gaze, soft green background |
| `zhangfei` | เตียวหุย | Fierce burly warrior, dark skin, wild spiky black beard, wide angry eyes, black headband, dark iron armor, gripping a serpent-shaped spear, roaring expression, soft green background |
| `zhugeliang` | จูกัดเหลียง | Serene young strategist, scholar's black cap, white Taoist robe with blue trim, holding a white feather fan, faint knowing smile, thin wisps of wind and stars behind him, soft green background |
| `zhaoyun` | จูล่ง | Handsome young general in shining silver armor and white cape, silver helmet with red tassel, holding a long silver spear, brave composed face, soft green background |

### Wei (วุย)
| key | ชื่อ | Prompt |
|---|---|---|
| `caocao` | โจโฉ | Ambitious warlord in his 40s, sharp calculating eyes, goatee, black official's hat with gold, dark blue robe over armor, one hand resting on a sword hilt, cold blue background |
| `simayi` | สุมาอี้ | Patient cunning strategist, narrow eyes, thin mustache, dark official cap, deep navy robe, hands folded inside sleeves, a subtle shadow behind him, cold blue background |
| `xiahoudun` | แฮหัวตุ้น | Battle-hardened general with a black eye patch over his left eye, full beard, steel helmet with red plume, blue-gray armor, fierce determined look, cold blue background |
| `zhangliao` | เตียวเลี้ยว | Bold cavalry general, goatee, steel helmet, dark blue armor with silver plates, holding a halberd, mid-charge pose with dust behind, cold blue background |
| `guojia` | กุยแก | Young brilliant advisor with a pale, slightly sickly face, gentle confident smile, scholar's cap, light robe with blue trim, holding a folding fan, cold blue background |

### Wu (ง่อ)
| key | ชื่อ | Prompt |
|---|---|---|
| `sunquan` | ซุนกวน | Young king with a reddish-purple beard and striking light eyes, golden crown, crimson and gold royal robe, standing confidently with river and ships faint behind, warm red background |
| `zhouyu` | จิวยี่ | Elegant handsome commander, red headband, crimson armored robe, holding a sword, burning warships reflected on a river behind him, warm red background |
| `sunshangxiang` | ซุนซ่างเซียง | Spirited young princess-warrior, hair in a bun with gold pins, red and gold light armor, holding a bow, confident smile, warm red background |
| `ganning` | กำเหลง | Rough former river pirate, tanned skin, spiky beard, feathers in his hair, bells on his belt, red sleeveless armor, holding twin hooked blades, grinning, warm red background |
| `luxun` | ลกซุน | Young calm scholar-general, smooth face, scholar's cap, cream robe with dark red trim, holding a book scroll, faint flames in the distance, warm red background |

### Qun (อิสระ)
| key | ชื่อ | Prompt |
|---|---|---|
| `lubu` | ลิโป้ | Mightiest warrior, proud fierce face, tall pheasant-feather crown, dark red and gold armor, holding a crescent halberd, a red horse's head faint behind, gray-ochre background |
| `diaochan` | เตียวเสี้ยน | Graceful beauty, hair in an elegant bun with gold ornaments, pink silk dress, holding a round silk fan, poised mysterious smile, moon behind her, gray-ochre background |
| `dongzhuo` | ตั๋งโต๊ะ | Heavy-set tyrant, thick full beard, smug cruel expression, black official hat, dark brown and gold robe, gold coins at his side, gray-ochre background |
| `yuanshao` | อ้วนเสี้ยว | Noble-born warlord, dignified goatee, golden crown, brown and gold robe, many banners behind him, proud upright posture, gray-ochre background |
| `huatuo` | ฮัวโต๋ | Wise old physician, long white beard and white hair, scholar cap, olive-green robe, holding a medicine gourd and acupuncture needles, gentle eyes, gray-ochre background |

---

## การ์ด (24) — สัดส่วน 4:3 เน้นสิ่งของ/ฉาก ไม่มีหน้าคน · บันทึกเป็น `public/cards/<key>.jpg`

### การ์ดพื้นฐาน
| key | ชื่อ | Prompt |
|---|---|---|
| `strike` | โจมตี | A single bronze sword slashing diagonally, motion streak of ink, sparks |
| `guard` | ตั้งรับ | A round wooden war shield with bronze rim deflecting an arrow |
| `elixir` | ยาวิเศษ | A small porcelain medicine bottle beside a ripe peach, soft glow |
| `poison` | ยาพิษ | A dark ceramic cup with green smoke rising, a viper coiled beside it |

### การ์ดกลยุทธ์
| key | ชื่อ | Prompt |
|---|---|---|
| `sabotage` | เผาเสบียง | Grain sacks and supply carts burning at night, embers in the air |
| `raid` | ปล้นค่าย | A shadowy hand snatching a pouch from a tent in an army camp at night |
| `duel` | ท้าประลอง | Two crossed swords clashing over a dusty battlefield, sparks |
| `volley` | ฝนธนู | A sky darkened by hundreds of arrows raining down |
| `barbarian` | ทัพโจรป่า | Wild bandit torches and spears emerging from a dark forest |
| `supply` | เสบียงหลวง | Royal granary with overflowing rice baskets and bundles of supplies |
| `feast` | งานเลี้ยงฉลอง | A banquet table with wine jugs, dishes and lanterns |
| `nullify` | ยับยั้ง | An open palm raised in a "stop" gesture, a glowing seal stamp, scattered tactic scrolls |
| `alliance` | สร้างพันธมิตร | Two hands clasping over a table with a map, two different banners behind |
| `lightning` | ฟ้าผ่า | A bolt of lightning striking a lone tree on a hill under dark clouds |
| `confine` | กักบริเวณ | A locked wooden door of a palace room with a paper seal across it |

### อุปกรณ์
| key | ชื่อ | Prompt |
|---|---|---|
| `ironSword` | กระบี่เหล็ก | A straight iron jian sword on a stand, simple and sturdy |
| `thunderSword` | ดาบสายฟ้า | A straight sword with faint lightning crackling along a dark steel blade |
| `bloodSword` | ดาบเลือด | A curved saber with a deep red blade and a red silk tassel |
| `veilBow` | ธนูม่านศร | A lacquered recurve bow with a fan of arrows in a quiver beside it |
| `ironShield` | โล่เหล็ก | A round iron shield with riveted rim and a tiger boss |
| `thunderHorse` | ม้าสายฟ้า | A grey stallion mid-gallop with a streaming white mane |
| `longSpear` | ทวนยาว | A long spear with red tassel, stretched diagonally across the image |
| `repeater` | หน้าไม้กล | A Chinese repeating crossbow with a bolt magazine on top |
| `greatBow` | คันธนูยักษ์ | A huge recurve bow taller than a man, drawn string, eagle in the sky |
| `piercer` | ง้าวทะลวงเกราะ | A heavy glaive splitting a breastplate of armor |
| `rhinoArmor` | เกราะหนังแรด | Thick dark leather lamellar armor on a stand |
| `rattan` | โล่หวาย | A woven rattan shield and rattan armor, light brown, intricate weave |
| `warHorse` | ม้าศึก | A strong armored warhorse standing guard, side view |
| `swiftHorse` | ม้าเร็ว | A sleek horse galloping fast with dust trailing, side view |
