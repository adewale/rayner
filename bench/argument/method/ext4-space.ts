import { page } from '../page.ts'
import { space, BLOCK, GiB, TiB, RESERVES } from '../../../scenes/explainers/ext4-space/model.ts'
// Evidence: ext4-space/model.test.ts records 22 mkfs.ext4 1.47.3 filesystems and Linux 6.8 statfs results.
const { layout:l, root, kernel, users }=space(TiB,5)
const gib=(blocks:number)=>(blocks*BLOCK/GiB).toFixed(2)
const count=(blocks:number)=>blocks.toLocaleString('en-US')
const rows=RESERVES.map(m=>{
  const s=space(TiB,m)
  return `<tr><td>${m}%</td><td>${gib(s.root)}</td><td>${gib(s.layout.metadata)}</td><td>${gib(s.users)}</td></tr>`
}).join('')
const ratio=(bytes:number)=>{
  const s=space(bytes,5)
  return (s.root/s.layout.metadata).toFixed(1)
}
export default page("Where does an empty ext4 filesystem’s space go?",`
<p>Format a 1 TiB disk and an ordinary user can write only <strong>${gib(users)} GiB</strong> of its 1,024 GiB. Most of the difference is still free. The default reserve holds 5% of the whole filesystem back for privileged use.</p>
<figure><b>Where the missing ${gib(l.blocks-users)} GiB went</b>
<div style="display:flex;height:2em;margin:1em 0" aria-hidden="true"><span style="flex:${root};background:#116762"></span><span style="flex:${l.metadata};background:#bd562e"></span><span style="flex:${kernel};min-width:1px;background:#192932"></span></div>
<table><tr><td>Free, reserved for root</td><td>${gib(root)} GiB</td></tr><tr><td>Occupied by metadata</td><td>${gib(l.metadata)} GiB</td></tr><tr><td>Kernel reserve</td><td>${kernel*BLOCK/2**20} MiB</td></tr></table>
<figcaption>The kernel’s separate reserve is so small it’s barely visible at the right edge.</figcaption></figure>
<p>Look at <code>df</code>’s Available column. Some blocks are already excluded from its filesystem size, and even free blocks may be unavailable to you. Subtracting Available from the raw disk size combines both effects.</p>
<h2>What’s on disk before your first file?</h2>
<p>Ext4 sets aside records called inodes for future files. Here ${count(l.inodes)} records take ${gib(l.inodeTables)} GiB. A recovery journal takes ${gib(l.journal)} GiB. Maps of used blocks, filesystem descriptions and initial files account for the remaining ${gib(l.other)} GiB.</p>
<h2>Change only the root reserve</h2>
<table><tr><th>Reserve</th><th>Root</th><th>Metadata</th><th>Available</th></tr>${rows}</table>
<small>GiB at three settings of <code>mkfs.ext4 -m</code>. Values rounded independently.</small>
<p>Setting <code>tune2fs -m 0</code> on this filesystem would release ${count(root)} blocks for ordinary users. Every metadata block stays put. So does the kernel reserve. You’d also give up the root reserve’s emergency headroom.</p>
<aside>The ratio depends on disk size. Here the 5% reserve is ${ratio(GiB)} times metadata on 1 GiB, ${ratio(TiB)} times on 1 TiB and ${ratio(20*TiB)} times on 20 TiB. The journal caps at 1 GiB and large disks get fewer inodes per byte. These figures use 4 KiB blocks, mkfs.ext4 1.47.3 defaults and Linux 6.8.</aside>`)
