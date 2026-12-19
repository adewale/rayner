// Trusted local artwork only.
export const navy='#182e3d',red='#c73d25',gold='#eaa83c',teal='#007373',paper='#faf6eb';
export const svg=(description,ink)=>`<svg viewBox="0 0 600 350" role="img" aria-label="${description}" xmlns="http://www.w3.org/2000/svg" font-family="system-ui" fill="${navy}">${ink}</svg>`;
export const rect=(x,y,w,h,color=navy)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${color}"/>`;
export const label=(x,y,text,size=24,color=navy)=>`<text x="${x}" y="${y}" font-size="${size}" text-anchor="middle" fill="${color}">${text}</text>`;
export const path=(d,fill)=>`<path d="${d}" fill="${fill}"/>`;
