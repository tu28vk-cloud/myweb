# موقع صانع — منصة عرض فيديوهات الذكاء الاصطناعي

موقع ثابت (HTML + CSS + JS) بدون أي برمجة خلفية، جاهز للنشر على GitHub Pages.

## لوحة التحكم
افتح `admin.html` على موقعك (مثلاً `https://USERNAME.github.io/REPO/admin.html`)، اربطها مرة وحدة بمفتاح GitHub،
وبعدها ترفع الفيديوهات وترتبها وتعدلها وتحذفها، وتغيّر اسم البراند والواتساب والإنستغرام.
كل حفظ يصير commit على GitHub، والموقع يتحدث خلال دقيقة تقريباً.

## الإضافة اليدوية (اختياري)
1. ضع الفيديو في مجلد `videos/` وصورة الغلاف في `posters/`.
2. عدّل `data/content.json` وأضف عنصراً في قائمة `works`:
   - `src`: الفيديو الكامل 1080p
   - `preview`: (اختياري) مقطع قصير 4–6 ثواني بدقة 720p للمعاينة داخل البطاقة
   - `poster`: صورة الغلاف (JPG أو WebP)
   - `ratio`: `"16:9"` أو `"9:16"`
3. فيديو الواجهة الرئيسية يوضع في `SITE.showreel.src`.

## أفضل إعدادات تصدير للويب
- MP4 بترميز H.264، دقة 1920×1080 (أو 1080×1920 للعمودي)
- معدل بت 6–8 ميغابت، مع خيار Fast start
- حاول تخلي كل فيديو أقل من 50MB (حد GitHub للملف الواحد 100MB)

أمر ffmpeg جاهز:
```
ffmpeg -i input.mp4 -c:v libx264 -crf 22 -preset slow -pix_fmt yuv420p -movflags +faststart -c:a aac -b:a 128k videos/name.mp4
ffmpeg -i input.mp4 -t 6 -vf scale=-2:720 -an -c:v libx264 -crf 28 -movflags +faststart videos/name-preview.mp4
ffmpeg -ss 2 -i input.mp4 -frames:v 1 -q:v 3 posters/name.jpg
```

## النشر على GitHub Pages
Settings ← Pages ← Deploy from branch ← `main` / root.
