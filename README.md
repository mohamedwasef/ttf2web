# ttf2web

Turn your font files into web-ready fonts with one command, and get the code to link them.

```bash
npx ttf2web ./fonts
```

![ttf2web demo page](docs/demo.png)

## What it does

You give it `.ttf` or `.otf` fonts. It gives you back a `webfonts` folder with:

- **`.woff2` files**: the same fonts, about 65% smaller, so your pages load faster.
- **`fonts.css`**: the linking code, already written for every weight.
- **`demo.html`**: a preview page where you can see the fonts and copy the code.

Arabic fonts stay intact: letters connect correctly because nothing is cut out of the font.

It also checks each font and tells you if something needs attention:

- **Licence**: warns when the font is flagged as not allowed for embedding.
- **Arabic support**: warns when Arabic-Indic digits, tashkeel, Persian/Urdu letters or Latin letters are missing.

## How to use it

**1. Put your fonts in a folder**, for example `fonts/`.

**2. Run the command:**

```bash
npx ttf2web ./fonts
```

**3. Link the result in your page:**

```html
<link rel="stylesheet" href="fonts/webfonts/fonts.css">
```

```css
body { font-family: 'Your Font Name', sans-serif; }
```

Not sure about the font name? Open `demo.html`. It shows the exact lines to copy.

## Using a Google Font

Paste the Google Fonts link instead of a folder. The fonts are downloaded to your project, so your site no longer loads anything from Google.

```bash
npx ttf2web "https://fonts.googleapis.com/css2?family=Cairo:wght@400;700"
```

Where to find the link: on Google Fonts, choose **Get font → Get embed code** and copy the link that starts with `https://fonts.googleapis.com/css2`. Keep the quotes around it.

Only need Arabic and English?

```bash
npx ttf2web "https://fonts.googleapis.com/css2?family=Cairo:wght@400;700" --subsets arabic,latin
```

## Options

| Option | What it does |
| --- | --- |
| `-o, --out <folder>` | Choose where the result goes |
| `-s, --subsets <list>` | Google Fonts only: keep certain scripts, e.g. `arabic,latin` |
| `-d, --display <value>` | Change `font-display` (default: `swap`) |
| `--no-demo` | Skip `demo.html` |

## Good to know

- **Do I have to convert?** No. Browsers read TTF. Converting only makes the files smaller.
- **Variable fonts** work. One file covers all weights, and the CSS uses a weight range (e.g. `font-weight: 400 700`) so the weights in between work too.
- **The checks only warn.** They never block the conversion. The licence warning reads a flag stored in the font, so always confirm with the font's actual licence.
- **Font licences**: only use fonts you are allowed to put on a website.
- Needs Node.js 18 or newer.

---

<div dir="rtl">

## بالعربي

أمر واحد يحوّل ملفات الخطوط لخطوط جاهزة للويب، ويديك كود الربط معاها.

```bash
npx ttf2web ./fonts
```

**بيطلعلك فولدر `webfonts` فيه:**

- ملفات `woff2`: نفس الخطوط بحجم أقل بحوالي 65%.
- ملف `fonts.css`: كود الربط جاهز لكل وزن.
- ملف `demo.html`: صفحة معاينة تنسخ منها الكود.

**الاستخدام في 3 خطوات:**

1. حط الخطوط في فولدر.
2. شغّل الأمر `npx ttf2web ./fonts`.
3. اربط ملف `fonts.css` في صفحتك.

**لو الخط من Google Fonts**، حط اللينك بدل الفولدر:

```bash
npx ttf2web "https://fonts.googleapis.com/css2?family=Cairo:wght@400;700"
```

الخطوط بتتحمل جوه مشروعك، وموقعك ما بيبقاش معتمد على سيرفرات جوجل.

الخطوط العربية بتفضل سليمة والحروف بتتشبك صح.

والأداة بتنبهك لو الخط مش مسموح استخدامه على الويب، أو لو ناقصه أرقام هندية أو تشكيل أو حروف إنجليزي.

</div>

## License

MIT
