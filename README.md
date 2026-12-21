# Lazzat — Telegram Mini App

Kafe va restoran uchun Telegram ichida ishlaydigan buyurtma ilovasi.

**Ilova manzili:** https://lazzat-kafe.vercel.app

## Nimalar bor

**Mijozlar uchun:**
- menyu, qidiruv, taom variantlari (porsiya, qoʻshimchalar), sevimlilar;
- savat, buyurtma turlari: yetkazib berish, olib ketish, zalda (stol raqami bilan);
- toʻlov: naqd pul, Click yoki Payme (Telegram ichida);
- promokodlar, aksiya bannerlari, 3 % keshbek bonus;
- buyurtma holatini kuzatish, taomlarga baho va sharh;
- oʻzbek va rus tillari, kunduzgi va tungi rejim (Telegram mavzusiga qarab).

**Egasi va adminlar uchun (shu ilovaning ichida):**
- yangi buyurtmalar, ularni qabul qilish va holatini oʻzgartirish;
- menyu muharriri: rasm, narx, stop-list;
- statistika: tushum, buyurtmalar, eng koʻp sotilgan taomlar;
- promokodlar, bannerlar, sharhlar, mijozlar va ularning bonuslari;
- xabarnoma (barcha mijozlarga xabar yuborish), sozlamalar, adminlar roʻyxati.

## Botni ulash (bir marta qilinadi)

Sizga kerak boʻladi: telefoningizdagi Telegram va **sozlash havolasi**. Bu havola Claude chatda yuborilgan va
`https://lazzat-kafe.vercel.app/setup?code=...` koʻrinishida boʻladi. Uni hech kimga bermang.

### 1. Bot yarating (agar hali yoʻq boʻlsa)
1. Telegramda **@BotFather** ni oching va **Start** tugmasini bosing.
2. `/newbot` deb yozib yuboring.
3. Botning nomini yuboring, masalan: `Lazzat`.
4. Botning username'ini yuboring. U oxiri `bot` bilan tugashi kerak, masalan: `lazzat_kafe_bot`.
5. BotFather uzun **token** yuboradi. U `1234567890:AAH...` koʻrinishida boʻladi. Uni bosib nusxalang.

### 2. Tokenni ilovaga qoʻying
1. Sozlash havolasini oching. Telefonda ham, kompyuterda ham ochsa boʻladi.
2. Nusxalangan tokenni maydonga qoʻying va **Botni ulash** tugmasini bosing.
3. Bir necha soniya kuting, **Bot ulandi** yozuvi chiqadi.

### 3. Ilova egasi boʻling
1. Sahifadagi **Telegramda ochish** tugmasini bosing. Kompyuterda boʻlsangiz, QR-kodni telefon kamerasi bilan skanerlang.
2. Telegramda botingiz ochiladi. **Start** tugmasini bosing.
3. Sozlash sahifasida **Hammasi tayyor!** yozuvi chiqadi. Endi siz bosh adminsiz.

Botdagi **Menyu** tugmasi, bot tavsifi va buyruqlari avtomatik sozlanadi.

### 4. Birinchi sozlamalar
Botda pastdagi **Menyu** tugmasini bosing. Ilova ochilgach, yuqori oʻng burchakdagi dumaloq profil belgisini bosing va **Admin panel** ni tanlang.
- **Sozlamalar → Aloqa**: telefon raqami, manzil, xarita havolasi, Instagram va Telegram kanal.
- **Menyu**: demo taomlarni oʻzingiznikiga almashtiring, rasmlarni yuklang, narxlarni tekshiring.
- **Sozlamalar → Ish vaqti**: hozir har kuni 10:00–23:00.
- Pastdagi **Saqlash** tugmasini bosishni unutmang.

### 5. Buyurtmalar xodimlar guruhiga kelsin (ixtiyoriy)
Telegramda xodimlar guruhini oching va botni guruhga qoʻshing. Siz admin boʻlganingiz uchun guruh avtomatik ulanadi.
Bot guruhga tasdiq xabarini yozadi. Guruh boʻlmasa, buyurtmalar adminlarning shaxsiy chatiga keladi.

### 6. Click va Payme orqali toʻlov (ixtiyoriy)
1. **@BotFather** → `/mybots` → botingiz → **Payments** boʻlimini oching.
2. **Click** yoki **Payme** ni tanlang va koʻrsatmalarga amal qiling.
3. Avval **Test** token oling. Shartnoma tuzilgach, **Live** token oling.
4. Tokenni ilovada qoʻying: **Admin panel → Sozlamalar → Toʻlov**, soʻng **Saqlash**.

Naqd toʻlov doim ishlaydi. Uni oʻsha boʻlimda oʻchirib qoʻyish mumkin.

## Agar Menyu tugmasi chiqmasa
Odatda bu avtomatik sozlanadi. Kerak boʻlsa, qoʻlda shunday qilinadi:
1. **@BotFather** → `/mybots` → botingizni tanlang.
2. **Bot Settings** → **Menu Button** → **Configure menu button**.
3. Manzilni yuboring: `https://lazzat-kafe.vercel.app`
4. Tugma nomini yuboring: `Menyu`

## Muhim
- Sozlash havolasini hech kimga bermang: u orqali botni almashtirish mumkin.
- Vercel hisobingizda ikki bosqichli himoyani (2FA) yoqing.
- Vercel'ning bepul **Hobby** tarifi tijorat maqsadida foydalanish uchun emas. Haqiqiy kafe uchun **Pro** tarifga
  oʻting (oyiga taxminan 20 $).

## Dasturchilar uchun
Joylash tartibi, loyiha nomi va arxitektura [CLAUDE.md](CLAUDE.md) faylida.
