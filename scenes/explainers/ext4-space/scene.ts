import type { Diagram } from '../../../explain/index.ts';
import type { Card } from '../../../explain/drawing.ts';
import type { Group, Mobject } from '../../../src/index.ts';
import { FadeOut } from '../../../src/index.ts';
import type { Box } from '../../../src/index.ts';
import { explain } from '../../../explain/index.ts';
import { studio } from '../lib/production.ts';
import { regionBox, mermaid, having } from '../../../explain/index.ts';
import type { DiagramPicture } from '../../../explain/index.ts';
import type { View } from '../lib/production.ts';
import {
  BLOCK,
  DEFAULT_RESERVE,
  INODE_SIZE,
  JOURNAL_STEPS,
  RESERVES,
  SIZES,
  bytesOf,
  journalBlocks,
  metadataPie,
  percent,
  space,
  times,
  wholePie,
} from './model.ts';
import { grouped } from '../lib/format.ts';
import type { Size, Slice, Space } from './model.ts';
import { checkedBy } from '../lib/claims.ts';
import { field } from '../lib/field.ts';

// Sources: e2fsprogs at tag v1.47.3 and Linux at tag v6.8; lines are quoted in model.ts and
// model.test.ts, which also freezes mkfs.ext4 1.47.3 runs and a mounted kernel's statfs.
const E2FS = 'https://github.com/tytso/e2fsprogs/blob/v1.47.3/';
const LINUX = 'https://github.com/torvalds/linux/blob/v6.8/fs/ext4/';
const STYLE = 'github-light';

// Slice colours by name. A pie's colours go by slice position and a morph keeps its config, so each
// pie's config lists the colours of the slices it will ever have, in order. The whole-disk pies keep the
// root reserve, the kernel's reserve and the metadata in their own colours, so free-but-reserved blocks
// never read as occupied ones; the metadata-only pie has a different whole and its own component colours.
const COLORS: Record<string, string> = {
  'Inode tables': '#8250df',
  Journal: '#bf8700',
  'Other metadata': '#1b7c83',
  Metadata: '#6e7781',
  'Users can write': '#4ac26b',
  'Kernel reserve': '#fb8f44',
  'Root reserve': '#cf222e',
};
const pie = (names: readonly string[], title: string, slices: readonly Slice[]) =>
  mermaid.pie(slices, {
    title,
    config: {
      pie: { legendPosition: 'right', textPosition: 0.68 },
      themeVariables: {
        ...Object.fromEntries(names.map((n, i) => [`pie${i + 1}`, COLORS[n]!])),
        pieLegendTextSize: '17px',
        pieSectionTextSize: '15px',
        pieTitleTextSize: '18px',
      },
    },
  });

const SIZE = 0.34;
// The pie on the left, a card on the right: wider than the 'side' region so that 13-digit counts
// fit beside their labels at full size.
const PIE: Box = [-7.55, -4.25, 1.05, 3.25];
/** What the steps record, accumulated: the fields the cards below draw from, each from the step that records it. */
interface Ext4State {
  disk: { size: Size; label: string; reserve: number };
  df?: { blocks: number; users: number; gone: number; pie: Slice[] };
  reserve?: { root: number; kernel: number; metadata: number; free: number; users: number; pie: Slice[] };
  inodes?: { type: string; inodeRatio: number; inodes: number; inodeTables: number; pie: Slice[] };
  journal?: { journal: number };
  other?: { groups: number; superGroups: number; superCopies: number; reservedGdt: number; bitmaps: number; files: number; other: number };
  descBlocks?: number;
  chosen?: { percent: number; root: number; users: number; gained: number; pie: Slice[] };
  chosenKernel?: number;
  sizes?: Record<string, { metadata: number; root: number; users: number }>;
  sizeBlocks?: Record<string, number>;
}
const CARD: Box = [1.35, -4.25, 7.55, 3.25];
// Only one pie is on stage at a time. Its marks survive the transition between cards.
type Ext4Shown = DiagramPicture & { journalRow?: string };

export default explain({
  meta: {
    sources: [
      E2FS + 'misc/mke2fs.conf.in#L1-L29',
      E2FS + 'misc/mke2fs.c#L1433-L1443',
      E2FS + 'misc/mke2fs.c#L2321-L2323',
      E2FS + 'misc/mke2fs.c#L2375-L2378',
      E2FS + 'misc/mke2fs.c#L2808-L2833',
      E2FS + 'misc/mke2fs.c#L3484-L3486',
      E2FS + 'misc/mke2fs.c#L3602',
      E2FS + 'misc/mke2fs.c#L3648-L3650',
      E2FS + 'misc/mke2fs.c#L520-L555',
      E2FS + 'misc/mke2fs.8.in#L637-L644',
      E2FS + 'misc/tune2fs.8.in#L475-L477',
      E2FS + 'lib/ext2fs/initialize.c#L58-L86',
      E2FS + 'lib/ext2fs/initialize.c#L266-L376',
      E2FS + 'lib/ext2fs/closefs.c#L23-L55',
      E2FS + 'lib/ext2fs/mkjournal.c#L359-L378',
      E2FS + 'lib/ext2fs/orphan.c#L217-L232',
      E2FS + 'lib/ext2fs/ext3_extents.h#L99',
      LINUX + 'super.c#L4255-L4283',
      LINUX + 'super.c#L6807-L6829',
      LINUX + 'balloc.c#L620-L666',
    ],
    // Sentences that reach past what one step draws, and the test that holds each.
    claims: [
      { says: 'disk grew by only 128 MiB', test: 'model.test.ts: the check answers’ words' },
      { says: 'users can write only', shown: true as const },
      ...checkedBy(
        'model.test.ts: the model gives dumpe2fs’s counts for every measured size and reserve',
        'two bitmaps in every group',
        'Every group has two bitmaps',
      ),
      { says: 'only the kernel’s', test: 'model.test.ts: the model gives the mounted kernel’s statfs' },
    ],
  },
  settings: [
    {
      id: 'size',
      label: 'Size',
      default: '1t',
      options: (Object.keys(SIZES) as Size[]).map((k) => ({ value: k, label: SIZES[k].label })),
    },
    {
      id: 'reserve',
      label: 'Root reserve',
      default: String(DEFAULT_RESERVE),
      options: RESERVES.map((m) => ({
        value: String(m),
        label: m === DEFAULT_RESERVE ? `-m ${m} (default)` : `-m ${m}`,
      })),
    },
  ] as const,
  style: STYLE, headingSize: 0.6,
  model: (options): Ext4State => ({ disk: { size: options.size, label: SIZES[options.size].label, reserve: Number(options.reserve) } }),
  shown: {} as Ext4Shown,
  narrative(say) {
    const answer = this.answer;
    const { size, label: name, reserve: m } = this.state.disk;
    const all = (Object.keys(SIZES) as Size[]).map(k => ({ k, label: SIZES[k].label, x: space(SIZES[k].bytes, m) }));
    const chosen = all.find(row => row.k === size)!.x,
      sp = m === DEFAULT_RESERVE ? chosen : space(SIZES[size].bytes, DEFAULT_RESERVE),
      l = sp.layout;
    const of = (n: number) => percent(n, l.blocks);
    const ofMeta = (n: number) => percent(n, l.metadata);
    // Reducing the reserve can only shrink or remove its slice. The default
    // breakdown gives every whole-disk pie the same ordered palette.
    const breakdown = wholePie(sp, 'users');
    const names = breakdown.map(x => x.label);
    // ------------------------------------------------------------------ the question: df on a new disk
    const gone = l.blocks - sp.users;
    const held = sp.root + sp.kernel;
    const gib = (blocks: number) => `${((blocks * BLOCK) / 2 ** 30).toFixed(1)} GiB`;
    say('df', {
      render: paintDf,
      title: `A new ${name} disk: users can write only ${of(sp.users)} of it`,
      line: `Predict: you haven’t added files yet. Where did ${size === '1g' ? bytesOf(gone) : gib(gone)} go?`,
      predict: { options: ['Mostly free but reserved', 'Mostly in use'], answer: held > l.metadata ? 'Mostly free but reserved' : 'Mostly in use' },
      // Linux super.c:6807-6831 ext4_statfs; measured with statfs on the mounted filesystem.
      caption: `Your account runs out of space, yet an administrator can still write to the same disk. The difference begins at formatting time. With the defaults in mkfs.ext4 1.47.3, each block holds ${BLOCK} bytes. Your allowance already excludes ${grouped(gone)} blocks. Some hold the filesystem’s own records. Others are still free.` });
    // ------------------------------------------------------------------ the answer: the reserve
    const kernelDrawn = names.includes('Kernel reserve');
    const ratio = times(sp.root, l.metadata);
    say('reserve', {
      render: paintReserve,
      title: `Answer: ${sp.percent}% is held back for root, ${ratio} all the metadata`,
      line: `Which needs more space, file records (inode tables) or the recovery log (journal)?`,
      predict: { options: ['Inode tables', 'Journal'], answer: l.inodeTables > l.journal ? 0 : 1, reveal: 'journal' },
      // mke2fs.c:2375-2378, 2832-2833; mke2fs.8.in:637-644; Linux super.c:4255-4283, balloc.c:620-665.
      caption: `${answer}. The user allowance stays at ${grouped(sp.users)} blocks. Metadata occupies ${grouped(l.metadata)} (${of(l.metadata)}). mke2fs reserves ${grouped(sp.root)} for root and the kernel holds back ${grouped(sp.kernel)}${
        kernelDrawn ? '' : `, ${of(sp.kernel)}, too thin to draw`
      }. Of the ${grouped(gone)} unavailable blocks, ${grouped(held)} are still free. Would lowering the reserve shrink metadata?` });
    // ------------------------------------------------------------------ inode tables
    const perInode = l.inodeRatio / 1024;
    say('inodes', {
      render: paintInodes,
      title: `Inode tables are ${ofMeta(l.inodeTables)} of the metadata`,
      line: `One ${INODE_SIZE}-byte inode per ${perInode} KiB of disk: ${grouped(l.inodes)} inodes.`,
      // mke2fs.c:1433-1443 size types; mke2fs.conf.in:7, 24-29 inode_ratio; mke2fs.c:2811-2812.
      caption: `This pie divides the ${grouped(l.metadata)} metadata blocks. An inode records one file, so mke2fs sets aside a fixed number, by the disk’s size type: one inode per 16 KiB for the default type, 512 MiB to under 4 TiB; per 32 KiB for big, under 16 TiB; and per 64 KiB for huge, above that. ${name}, of the ${l.type} type, gets ${grouped(
        l.inodes,
      )} inodes of ${INODE_SIZE} bytes, in tables set aside now: ${grouped(l.inodeTables)} blocks, ${of(l.inodeTables)} of the disk.` });
    say('journal', {
      render: paintJournal,
      title:
        l.journal === 262144
          ? `The journal stops growing at 1 GiB`
          : `The journal is ${bytesOf(l.journal)}, ${ofMeta(l.journal)} of the metadata`,
      line: `It doubles with disk size from 16 MiB to 1 GiB; here ${of(l.journal)} of the disk.`,
      // mkjournal.c:359-378.
      caption: `The journal records updates so ext4 can recover after a crash. It needs room even before you write a file. As disk size rises, mke2fs doubles the journal in steps from 16 MiB at 128 MiB to 1 GiB at 128 GiB, then stops. ${name} gets ${grouped(
        l.journal,
      )} blocks, ${bytesOf(l.journal)}: ${ofMeta(l.journal)} of the metadata and ${of(l.journal)} of the disk.` });
    say('other', {
      render: paintOther,
      kind: 'detail',
      title: `The other ${grouped(l.other)} blocks: copies, bitmaps and the first files`,
      line: `Superblock copies in ${l.superGroups} of ${grouped(l.groups)} groups; two bitmaps in every group.`,
      // closefs.c:23-55 (sparse_super); initialize.c:58-86 (reserved GDT); mke2fs.c:475-555, 3656-3667.
      caption: `Group 0, group 1 and groups that are powers of 3, 5 or 7 keep a copy of the superblock and group descriptors: ${l.superGroups} of ${grouped(
        l.groups,
      )} groups${l.reservedGdt ? `, each with ${l.reservedGdt} spare descriptor blocks for growing the filesystem` : ''}. Every group has two bitmaps. The root directory, lost+found, the orphan file and ${
        l.files.resize + l.files.journalTree > 1 ? 'two index blocks' : 'an index block'
      } take ${l.filesTotal} blocks.` });
    const gained = chosen.users - sp.users;
    if (m !== DEFAULT_RESERVE) {
      say('chosen', {
        render: paintChosen,
        title: `With -m ${m}, users can write ${of(chosen.users)}`,
          line:
            m === 0
              ? `Only the kernel’s ${grouped(chosen.kernel)} blocks are held back; users gain ${bytesOf(gained)}.`
              : `Root keeps ${grouped(chosen.root)} blocks; users gain ${bytesOf(gained)}.`,
          // mke2fs.c:1905-1907 reads -m; mke2fs.c:2832-2833; tune2fs.8.in:475-477 for tune2fs -m.
          caption: `Compare the user counts before and after lowering the root reserve from ${DEFAULT_RESERVE}% to ${m}%. Add the blocks users can write to those reserved for root. The sum stays at ${grouped(sp.users + sp.root)}. Users gain ${grouped(gained)} blocks because the same free blocks now admit ordinary writes. The ${grouped(l.metadata)} metadata blocks and the kernel reserve stay put. ${
            m === 0 ? 'Root now has the same space as any other user.' : 'You can also change the reserve later with tune2fs -m.'
          }` });
    }
    // ------------------------------------------------------------------ three sizes
    const share = (x: Space, n: number) => percent(n, x.layout.blocks);
    say('sizes', {
      render: paintSizes,
      title: `At -m ${m}, users can write ${all.map((a) => share(a.x, a.x.users)).join(', ')} of ${all.map((a) => a.label).join(', ')}`,
      line: `Metadata falls from ${all.map((a) => share(a.x, a.x.layout.metadata)).join(' to ')} of the disk as disks grow.`,
      caption: `Metadata shrinks as a share of the disk, from ${all.map((a) => share(a.x, a.x.layout.metadata)).join(' to ')}, because the journal stops at 1 GiB and larger disks get fewer inodes per byte. ${
        m === 0
          ? 'At -m 0 the users gain the blocks once reserved for root. The same free blocks have changed hands. The metadata stays put.'
          : `A ${m}% reserve grows with the disk: at 20 TiB it is ${bytesOf(all[2]!.x.root)}, ${times(all[2]!.x.root, all[2]!.x.layout.metadata)} the metadata. At -m 0 those blocks go to users. The metadata stays put.`
      }` });

    const { scene: canvas, stage: s } = studio(this);
    const mark = (view: View, slice: string, as = 'this step') => {
      return s.action({ shown: { ...canvas.shown, marks: { [`slice:${slice}`]: { color: s.look.emphasis, as } } }, runTime: 0.45 });
    };
    const whole = (slices: Slice[], label = name) => ({ source: pie(names, `Every 4 KiB block of ${label}`, slices) });
    // The opening pie names only what df shows: what users can write, and what they cannot.
    const openPie: Slice[] = [
      { label: 'Not available', value: gone },
      { label: 'Users can write', value: sp.users },
    ];
    const answerSource = (state: Ext4State) => whole(state.reserve?.pie ?? field(state, 'df').pie, state.disk.label);
    let disk: Diagram;
    let answerView: View<Group, Ext4State, Ext4Shown>;
    let side: { at: Box; size: number; };
    let parts: View<Mobject, Ext4State, Ext4Shown>;
    let inodeCard: View<Card, Ext4State, Ext4Shown>;
    let journalCard: View<Card, Ext4State, Ext4Shown>;

    async function paintDf() {
      const drawAnswer = await s.prepareDiagrams([whole(openPie), whole(breakdown)], { box: PIE });
      canvas.state.df = { blocks: l.blocks, users: sp.users, gone, pie: openPie };
      disk = await s.show(answerSource(canvas.state), { box: PIE });
      answerView = await s.action({ add: (state, _, shown) => drawAnswer(answerSource(state), shown), runTime: 0 });
      // Compare the picture the animation landed on with a fresh source selected from state.
      answerView.current.become(disk.picture());
      disk.showBy(answerView);
      side = { at: CARD, size: SIZE };
      await s.card(state => {
        const { disk, df } = having(state, 'df');
        return { ...side, title: 'statfs after mkfs.ext4', rows: [
          ['Disk', `${disk.label}, ${grouped(df.blocks)} blocks`],
          ['df Avail', `${grouped(df.users)} blocks`],
          ['Users can write', percent(df.users, df.blocks)],
          ['Not available', `${grouped(df.gone)} blocks`],
        ] };
      });
    }

    async function paintReserve() {
      await s.action({ draw: disk });
      canvas.state.reserve = {
        root: sp.root,
        kernel: sp.kernel,
        metadata: l.metadata,
        free: l.free,
        users: sp.users,
        pie: breakdown,
      };
      // Not available splits into its three parts, re-coloured from the answer's own config.
      s.liveDiagram(disk);
      await disk.morph(
        answerSource(canvas.state),
        {
          ops: [
            { kind: 'rename_slice', from: 'Not available', to: 'Metadata' },
            { kind: 'set_slice_value', label: 'Metadata', value: field(canvas.state, 'reserve').metadata },
            ...breakdown.slice(2)
              .map((x) => ({ kind: 'add_slice', label: x.label, value: x.value })),
          ],
        },
      );
      await s.action({ add: answerView, runTime: 0 });
      answerView.current.become(disk.picture());
      disk.showBy(answerView);
      await mark(answerView, 'Root reserve', 'the answer');
      await s.card(state => {
        const { df, reserve } = having(state, 'df', 'reserve');
        return { ...side, title: 'Where the blocks go', rows: [
          ['Blocks', grouped(df.blocks)],
          ['Metadata', `- ${grouped(reserve.metadata)}`],
          ['Free', grouped(reserve.free)],
          [`Root, ${DEFAULT_RESERVE}%`, `- ${grouped(reserve.root)}`],
          ['Kernel', `- ${grouped(reserve.kernel)}`],
          ['Users can write', grouped(reserve.users)],
          ['Root / metadata', times(reserve.root, reserve.metadata)],
        ] };
      });
    }

    async function paintInodes() {
      canvas.state.inodes = {
        type: l.type,
        inodeRatio: l.inodeRatio,
        inodes: l.inodes,
        inodeTables: l.inodeTables,
        pie: metadataPie(l),
      };
      canvas.shown = {};
      const slices = canvas.state.inodes.pie;
      const metadata = await s.action({ draw: s.show({
        source: pie(slices.map(x => x.label), `The ${grouped(field(canvas.state, 'reserve').metadata)} metadata blocks`, slices),
      }, { box: PIE }) });
      parts = s.diagramView(metadata, (_, shown) => shown);
      await mark(parts, 'Inode tables');
      inodeCard = await s.card(state => {
        const { inodes, df } = having(state, 'inodes', 'df');
        return { ...side, title: 'Inode tables', rows: [
          ['Size type', inodes.type],
          ['One inode per', `${inodes.inodeRatio / 1024} KiB`],
          ['Inodes', grouped(inodes.inodes)],
          ['Bytes each', INODE_SIZE],
          ['Blocks', grouped(inodes.inodeTables)],
          ['Of the disk', percent(inodes.inodeTables, df.blocks)],
        ] };
      });
    }

    async function paintJournal() {
      // The last card goes (the pie, shown by its view, stays), and the pie marks this step's slice.
      await canvas.play(new FadeOut(inodeCard, { runTime: 0.3 }));
      await mark(parts, 'Journal');
      // The table's rows from the model: each step's first disk size and its journal.
      const steps = JOURNAL_STEPS.map((b) => [`From ${bytesOf(b)}`, bytesOf(journalBlocks(b))] as [string, string]);
      canvas.state.journal = { journal: l.journal };
      // The table is the same in every scenario; its lit row, in `shown`, is the step this disk's blocks reach.
      journalCard = await s.card((state, shown) => ({
        ...side, title: 'Journal by disk size', rows: steps, key: 'journal',
        lit: shown.journalRow ? { row: shown.journalRow, as: state.disk.label } : null,
      }));
      await s.action({ shown: { ...canvas.shown, journalRow: steps[JOURNAL_STEPS.findLastIndex(b => b <= l.blocks)]![0] }, runTime: 0.4 });
    }

    async function paintOther() {
      await canvas.play(new FadeOut(journalCard, { runTime: 0.3 }));
      await mark(parts, 'Other metadata');
      // The descriptor blocks in each copy, which the card's "Blocks a copy" row adds up.
      canvas.state.descBlocks = l.descBlocks;
      canvas.state.other = {
        groups: l.groups,
        superGroups: l.superGroups,
        superCopies: l.superCopies,
        reservedGdt: l.reservedGdt,
        bitmaps: l.bitmaps,
        files: l.filesTotal,
        other: l.other,
      };
      await s.card(state => {
        const { other, descBlocks, df } = having(state, 'other', 'descBlocks', 'df');
        return { ...side, title: 'Other metadata', rows: [
          ['Groups with copies', other.superGroups],
          ['Blocks a copy', other.reservedGdt ? `1 + ${descBlocks} + ${other.reservedGdt}` : `1 + ${descBlocks}`],
          ['All copies', grouped(other.superCopies)],
          ['Bitmaps', grouped(other.bitmaps)],
          ['First files', grouped(other.files)],
          ['Other metadata', grouped(other.other)],
          ['Of the disk', percent(other.other, df.blocks)],
        ] };
      });
    }

    async function paintChosen() {
        canvas.shown = {};
        const adjusted = await s.action({ draw: s.show(whole(breakdown), { box: PIE }) });
        canvas.state.chosen = {
          percent: m,
          root: chosen.root,
          users: chosen.users,
          gained,
          pie: wholePie(chosen, 'users'),
        };
        canvas.state.chosenKernel = chosen.kernel;
        const users = { kind: 'set_slice_value', label: 'Users can write', value: chosen.users };
        const ops = m === 0
          ? [{ kind: 'remove_slice', label: 'Root reserve' }, users]
          : [users, { kind: 'set_slice_value', label: 'Root reserve', value: chosen.root }];
        await adjusted.morph(whole(canvas.state.chosen.pie), { ops });
        await mark(s.diagramView(adjusted, (_, shown) => shown), 'Users can write', 'changed');
        await s.card(state => {
          const { chosen, chosenKernel, df, reserve } = having(state, 'chosen', 'chosenKernel', 'df', 'reserve');
          return { ...side, title: `mkfs.ext4 -m ${chosen.percent}`, rows: [
            [`Root, ${chosen.percent}%`, grouped(chosen.root)],
            ['Kernel', grouped(chosenKernel)],
            ['Metadata unchanged', grouped(reserve.metadata)],
            [`Users at ${DEFAULT_RESERVE}%`, grouped(reserve.users)],
            [`Users at ${chosen.percent}%`, grouped(chosen.users)],
            ['Of the disk', percent(chosen.users, df.blocks)],
            ['Gained', bytesOf(chosen.gained)],
          ] };
        });
    }

    async function paintSizes() {
      canvas.shown = {};
      canvas.state.sizes = Object.fromEntries(
        all.map((a) => [a.k, { metadata: a.x.layout.metadata, root: a.x.root, users: a.x.users }]),
      );
      // Each disk's blocks, the whole its shares are of.
      canvas.state.sizeBlocks = Object.fromEntries(all.map((a) => [a.k, a.x.layout.blocks]));
      await s.action({ draw: s.card(state => {
        const { sizes, sizeBlocks, disk } = having(state, 'sizes', 'sizeBlocks');
        return {
          at: regionBox('full', { top: 2.6, bottom: -3.6 }), size: 0.42,
          title: `mkfs.ext4 -m ${disk.reserve}, shares of each disk`,
          lit: { row: disk.label, as: 'this scenario' },
          rows: all.map(({ k, label }) => {
            const x = sizes[k]!, of = (n: number) => percent(n, sizeBlocks[k]!);
            return [label, `metadata ${of(x.metadata)}, root reserve ${of(x.root)}, users ${of(x.users)}`];
          }),
        };
      }) });
    }
  },
});
