// A shared sheet of paper for the model-backed pages. Authors supply ordinary HTML.
export function page(title: string, body: string, lang = 'en') {
  return `<!doctype html><html lang="${lang}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title><style>
*{box-sizing:border-box}body{font:18px/1.55 system-ui,sans-serif;margin:0;background:#faf9f6;color:#142f38;overflow-wrap:anywhere}
main{max-width:42em;padding:clamp(1rem,4vw,3rem);margin:auto}
h1,h2{letter-spacing:-.035em;line-height:1.1;text-wrap:balance}
h1{font-size:clamp(1.9rem,6vw,3.5rem);border-top:6px solid #b63b1d;padding-top:.55em}
figure,aside,blockquote,pre{margin:1.4em 0;padding:1em;background:#e6efec;border-radius:.35em}
figure,pre{overflow:auto}figcaption,small{font-size:.9em}
svg,img{max-width:100%;height:auto}svg{display:block;margin:auto}
table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums;font-size:.92em}
th,td{text-align:left;border-bottom:1px solid #a9c0bf;padding:.35em}
strong,b{color:#922f19}button,select,input{font:inherit;max-width:100%;padding:.28em}summary{cursor:pointer}
pre{white-space:pre-wrap}code{font-size:.93em}a{color:#005c63}
</style><main><h1>${title}</h1>${body}</main></html>`;
}
