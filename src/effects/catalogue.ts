// The "/" effects: what each is called, what it can say, and when an editor should reach for it.
// Read by the editor, the server and the agent, so there is one list.

export type Group = 'Cards' | 'Social' | 'Video tricks' | 'Around you' | 'Scene' | 'Notifications' | 'Carousels' | 'Transitions' | 'Backgrounds';
export interface Field { key: string; label: string; kind: 'text' | 'lines' | 'city' | 'hue' | 'colour' | 'image' | 'images'; hint?: string; /** Takes videos and any other file as well as pictures. */ any?: boolean; /** The most it holds. */ max?: number; /** Filled from the person's saved profile. */ profile?: boolean }
export interface Effect { id: string; name: string; group: Group; line: string; use: string; seconds: number; fields: Field[]; /** What the strength slider does, when it does anything. */ strength?: string; /** Content that must be real before the video is exported. */ needs?: string[]; /** Where in it the menu takes its picture, as a share of its length. */ poster?: number; /** Sound effects that go with it, at seconds inside it. */ sounds?: [kind: 'click' | 'ding' | 'pop' | 'whoosh', at: number][] }

const text = (key: string, label: string, hint?: string): Field => ({ key, label, kind: 'text', hint });
const lines = (key: string, label: string, hint?: string): Field => ({ key, label, kind: 'lines', hint });
const profile = (key: string, label: string, kind: Field['kind'] = 'text'): Field => ({ key, label, kind, profile: true });
const WHO = [profile('photo', 'Photo', 'image'), profile('username', 'Username')];
const e = (id: string, name: string, group: Group, line: string, use: string, seconds: number, fields: Field[] = [], extra: Partial<Effect> = {}): Effect => ({ id, name, group, line, use, seconds, fields, ...extra });

/** A moving background (drawn by backgrounds.js, in its own colour until the person picks one). */
const bg = (id: string, name: string, line: string, use: string) =>
  e(id, name, 'Backgrounds', line, use, 4, [{ key: 'colour', label: 'Colour', kind: 'colour' }], { strength: 'Speed' });
const BACKGROUNDS: Effect[] = [
  bg('pinstripe', 'Pinstripe', 'Fine lines drift', 'A calm base for a headline.'),
  bg('ruled', 'Ruled fade', 'White falls into colour', 'Light and clean, for dark words.'),
  bg('square-grid', 'Square grid', 'Grid moves diagonally', 'A bold base for a headline or number.'),
  bg('horizon', 'Horizon floor', 'Grid floor runs at you', 'What comes next, the future.'),
  bg('dot-wave', 'Dot wave', 'Dots swell in a ring', 'Numbers and lists.'),
  bg('graph-paper', 'Graph paper', 'Paper with a slow pan', 'Tutorials and breakdowns, dark words.'),
  bg('fluted-glass', 'Fluted glass', 'Colour behind ribbed glass', 'The hook or a title.'),
  bg('aurora', 'Soft aurora', 'Colour clouds with grain', 'A quote.'),
  bg('stage-beams', 'Stage beams', 'Light sweeps from above', 'Revealing a name or product.'),
  bg('contour', 'Contour lines', 'Map lines morph', 'A journey or a strategy.'),
  bg('warp-grid', 'Warp grid', 'Grid bends round a pull', 'Tech topics.'),
  bg('flow-lines', 'Flow lines', 'Thin strands wave', 'AI, data, motion.'),
  bg('silk', 'Silk', 'Folds of satin', 'Luxury and beauty.'),
  bg('halftone', 'Halftone', 'Bold print dots', 'Playful or loud lines, dark words.'),
  bg('sunburst', 'Sunburst', 'Retro rays turn', 'An announcement or a win.'),
  bg('light-leak', 'Light leak', 'Film burn warmth', 'A memory or a story.'),
  bg('rings', 'Rings', 'Rings spread outward', 'One idea in the middle.'),
  bg('bokeh', 'Bokeh', 'Soft lights rise', 'A warm ending.'),
];
/** Cards that draw only themselves, so a background can run underneath them. */
const OVER_BACKGROUND = new Set(['checklist', 'notes', 'follow', 'yt-island', 'yt-bell', 'sticker-note']);
const isBackground = (id: string) => BACKGROUNDS.some((x) => x.id === id);
/** Whether two effects cannot be on screen at the same time. */
export const clash = (a: string, b: string) => (a.startsWith('tr-') || b.startsWith('tr-') ? a.startsWith('tr-') && b.startsWith('tr-') : !((isBackground(a) && OVER_BACKGROUND.has(b)) || (isBackground(b) && OVER_BACKGROUND.has(a))));

const PICS: Field = { key: 'images', label: 'Your pictures', kind: 'images', hint: 'Otherwise frames from your video' };
const TITLE = text('title', 'Words on it');
const folderFields: Field[] = [{ key: 'images', label: 'Your files', kind: 'images', hint: 'Pictures, videos, any file', any: true, max: 20 }, { ...lines('items', 'Names', 'report.pdf, or a caption'), max: 20 }, text('count', 'How many files', 'Counted from your files'), text('title', 'Folder label', 'Otherwise the number of files')];
const swish = (at = 0): Effect['sounds'] => [['whoosh', at]];
const carousel = (id: string, name: string, line: string, use: string) => e(id, name, 'Carousels', line, use, 4, [PICS, TITLE], { sounds: swish(0.1) });
const move = (id: string, name: string, line: string, use: string, seconds: number) => e(id, name, 'Transitions', line, use, seconds, [], { sounds: swish(0), poster: 0.44 });
const SAYS: Field = { key: 'says', label: 'Words under it', kind: 'lines', hint: 'words | second they start', max: 12 };
const PAPER: Effect[] = [
  e('serif-type', 'Tall serif type', 'Scene', 'Small words, then one typed huge', 'The word or short phrase a line turns on, over the speaker. content.line is the words just before it (up to four spread across), content.word the tall one (one to three words), content.at [second it starts typing].', 2.5, [text('line', 'Small words'), text('word', 'Tall word')], { needs: ['word'], sounds: [['click', 0.35]] }),
  e('paper-band', 'Paper band', 'Scene', 'You as a band across off-white paper', 'The opening line, or a quiet aside. content.says is what is being said, as "words | second"; content.below puts it under the picture.', 3.5, [SAYS, text('below', 'Words below', 'yes')]),
  e('paper-photo', 'Instant photo', 'Scene', 'You inside an instant photo, a word under', 'A question, a label someone gave you, the thing they wanted. content.word is typed on the photo, content.at [second], content.says the line spoken.', 3, [text('word', 'On the photo'), SAYS], { sounds: [['pop', 0]] }),
  e('paper-card', 'Video card', 'Scene', 'A video post that grows, a torn strip under it', 'Naming the idea. content.title is the card title, content.word the line on the torn strip, content.at [second the strip wipes in], content.says the speech.', 5, [text('title', 'Card title'), text('word', 'On the strip'), profile('username', 'Name under'), SAYS], { sounds: swish(0) }),
  e('paper-player', 'Old video player', 'Scene', 'An old player window with a typed checklist', 'Steps, tests or questions the speaker gives. content.items are "text | second", only what they said; content.says is the speech.', 4, [{ ...lines('items', 'Checklist', 'text | second'), max: 3 }, SAYS], { needs: ['items'], sounds: swish(0) }),
  e('paper-shrink', 'Shrink to paper', 'Scene', 'The shot pulls back onto paper and ends', 'The last line of the video. content.says is that line.', 3, [SAYS], { sounds: swish(0) }),
];
const PACK: Effect[] = [
  e('imessage', 'iMessage popups', 'Notifications', 'Messages drop in from the top', 'Someone texts, people keep asking, a reaction arriving. content.items is a list like ["Alex | did you see this?"], only messages the speaker said or the person gave.', 4.5, [lines('items', 'Messages', 'Name | message')], { needs: ['items'], sounds: [['ding', 0.15], ['pop', 1.1]] }),
  e('gmail-alert', 'Gmail popups', 'Notifications', 'Emails drop in from the top', 'Emails, pressure, an inbox filling up, a client or a receipt. content.items is a list like ["Sender | Subject | first words"], only what the speaker said or the person gave.', 4.5, [lines('items', 'Emails', 'Sender | Subject | preview')], { needs: ['items'], sounds: [['ding', 0.15], ['pop', 1.1]] }),
  e('folder-burst', 'Folder burst', 'Cards', 'Files pop out of a folder and float', 'Files, documents, "I have all of it", a library or a toolkit. The look follows the number: one is shown big, a few fan out, many swirl. content.images takes pictures and videos from assets/ (videos play in their card); other files go in content.items by name, like "report.pdf".', 4, folderFields, { sounds: [['whoosh', 0.55], ['pop', 0.7]] }),
  e('folder-around', 'Folder around you', 'Around you', 'Files fly out and circle you', 'Like the folder, when the speaker should stay on screen.', 4, folderFields, { sounds: [['whoosh', 0.55], ['pop', 0.7]] }),
  carousel('coverflow', 'Coverflow', 'Pictures flip past in depth', 'Several products, results or examples, one at a time.'),
  carousel('arc-carousel', 'Arc carousel', 'Pictures ride an arc', 'A body of work, or the ending asking to follow.'),
  carousel('tilted-trio', 'Tilted trio', 'One big, two leaning beside it', 'Choices or versions compared quickly.'),
  carousel('drum-roll', 'Drum roll', 'Pictures roll like a drum', 'A long list going by: many tries, many clients.'),
  carousel('rising-column', 'Rising column', 'A feed that keeps rising', 'Scrolling, posting often, a stream of content.'),
  carousel('collage-open', 'Collage opens', 'A ring of tiles, one opens', 'Introducing a topic or "behind this".'),
  carousel('stack-burst', 'Stack burst', 'A stack explodes into depth', 'Everything at once: overwhelm, abundance, a reveal.'),
  carousel('triple-panels', 'Triple panels', 'Three tall strips snap through', 'A fast montage of moments.'),
  move('tr-whip', 'Whip pan', 'The camera whips to the next shot', 'The default fast transition: a new point, energy up.', 0.36),
  move('tr-zoom-in', 'Zoom through', 'Dives into the next shot', 'Going deeper into a detail or the answer.', 0.4),
  move('tr-zoom-out', 'Zoom out', 'Pulls back into the next shot', 'Stepping back to the bigger picture.', 0.4),
  move('tr-roll', 'Vertical roll', 'Rolls up to the next shot', 'The next item of a list.', 0.4),
  move('tr-spin', 'Spin snap', 'A quick turn into the next shot', 'A twist or a surprise, rarely.', 0.45),
  move('tr-glide', 'Glide', 'A soft drift across the cut', 'Almost anywhere: a calm, smooth change of point.', 0.5),
  move('tr-dissolve', 'Dissolve', 'A soft dip across the cut', 'The gentlest change: a new thought, a new tone.', 0.42),
  move('tr-flash', 'Flash cut', 'A warm flash across the cut', 'A hit moment: a reveal, a number, a memory.', 0.28),
  move('tr-glitch', 'Glitch slice', 'The picture tears and snaps', 'Something broke, tech, a mistake.', 0.34),
  move('tr-push-up', 'Push up', 'The next shot pushes the last away', 'Moving briskly down a list.', 0.4),
  move('tr-slide-in', 'Slide in', 'The next shot slides over', 'A calm change of topic.', 0.45),
  move('tr-slide-out', 'Slide out', 'The last shot slides away', 'Leaving a thought behind.', 0.45),
  move('tr-split-doors', 'Split doors', 'The shot parts to show the next', 'Opening up a reveal.', 0.5),
  move('tr-paper-tear', 'Paper tear', 'The shot rips in two', 'A break from the old way, a story turn.', 0.75),
  move('tr-paper-drop', 'Paper cut-out', 'The next shot drops in as paper', 'Handmade, playful or story content.', 0.7),
  move('tr-paper-strips', 'Paper strips', 'Strips assemble the next shot', 'Collage and creative content.', 0.7),
];
const NAMED = profile('name', 'Name');
const tap: Effect['sounds'] = [['click', 2], ['ding', 2.4]];
const SOCIAL: Effect[] = [
  e('yt-glass', 'Subscribe, glass', 'Social', 'Your channel on glass, button and bell', 'The speaker asks people to subscribe on YouTube.', 4.5, [profile('photo', 'Photo', 'image'), NAMED, profile('username', 'Username'), text('line', 'Second line', 'Otherwise your handle')], { needs: ['name'], sounds: tap }),
  e('yt-island', 'Subscribe, island', 'Social', 'A black pill opens at the top', 'A quick subscribe ask that keeps the face clear.', 4.5, [profile('photo', 'Photo', 'image'), NAMED, profile('username', 'Username')], { needs: ['name'], sounds: tap }),
  e('yt-bell', 'Subscribe, bell', 'Social', 'Button squeezes into a ringing bell', 'The speaker says to subscribe or turn the bell on.', 4, [], { sounds: [['click', 2], ['ding', 2.5]] }),
  e('yt-channel', 'Channel card', 'Social', 'Photo, name, subscribe, like, share', 'The ending, asking to subscribe, like and share.', 4.5, [profile('photo', 'Photo', 'image'), NAMED, profile('username', 'Username')], { needs: ['name'], sounds: [['click', 2]] }),
  e('save-post', 'Save this', 'Social', 'Bookmark drops into place', 'The speaker says to save the video.', 4, [text('title', 'Title', 'Save this for later'), text('line', 'Second line')], { sounds: [['click', 2], ['pop', 2.1]] }),
  e('sticker-note', 'Sticker note', 'Social', 'A hand-written note slaps on', 'A casual reminder in the creator\'s own words, often to save or share.', 3.5, [text('note', 'Note', 'save this before you forget')], { sounds: [['pop', 0.35]] }),
  e('comment-word', 'Comment a word', 'Social', 'The word types into the comment bar', 'The speaker asks to comment a word. content.word is exactly the word they said.', 4.5, [profile('photo', 'Photo', 'image'), profile('username', 'Username'), text('word', 'Word')], { needs: ['word'], sounds: [['click', 2]] }),
  e('comment-glass', 'Comment word, glass', 'Social', 'Big word on glass with send', 'The speaker asks to comment a word. content.word is exactly the word they said.', 4.5, [profile('photo', 'Photo', 'image'), profile('username', 'Username'), text('word', 'Word')], { needs: ['word'], sounds: [['click', 2]] }),
];
const TRICKS: Effect[] = [
  e('frame-breakout', 'Frame breakout', 'Video tricks', 'Picture shrinks, your head stays out', 'A strong claim or the turn into the main point.', 3.5),
  e('phone-breakout', 'Phone breakout', 'Video tricks', 'You in a phone, head coming out', 'Talking about phones, apps or social media.', 3.5),
  e('echo-clones', 'Echo clones', 'Video tricks', 'Copies of you a beat behind', 'Energy: doing many things, or repeating.', 3.5),
  e('words-behind', 'Words behind you', 'Video tricks', 'Your words run behind your head', 'The hook, with two or three words the speaker says.', 3, [text('word', 'Words')]),
  e('multiply', 'Multiply', 'Video tricks', 'One of you becomes four, then nine', 'Scale, volume, "everyone".', 3),
  e('spin-ring', 'Spinning ring', 'Video tricks', 'Moments of your video turn in 3D', 'A recap or a quick montage.', 3.5),
  e('gallery-wall', 'Gallery wall', 'Video tricks', 'A tilted wall of your moments', 'A recap, or a hook that promises a lot.', 3),
  e('slice-in', 'Slice in', 'Video tricks', 'Three slices lock into one', 'Opening a new part.', 2.2, [], { poster: 0.4 }),
  e('word-zoom', 'Zoom through a word', 'Video tricks', 'Fly through the word into you', 'The very start, or a new chapter.', 2.6, [text('word', 'Word')]),
  e('glitch', 'Glitch hit', 'Video tricks', 'Colour split and torn lines', 'One punch word: a mistake, a shock.', 1.5),
  e('tape-rewind', 'Tape rewind', 'Video tricks', 'The last seconds run backwards', '"Let me go back", "wait".', 1.5),
  e('snapshot', 'Snapshot', 'Video tricks', 'The moment becomes an instant photo', 'A memory or a moment worth keeping.', 3, [text('caption', 'Caption')], { sounds: [['click', 0.6]] }),
  e('camcorder', 'Camcorder', 'Video tricks', 'Recording screen with quick zooms', 'Behind the scenes, a story from real life.', 4),
  e('tv-off', 'TV off and on', 'Video tricks', 'Collapses like an old TV, snaps back', 'A hard change of subject.', 2.2, [], { poster: 0.38 }),
];

const AROUND: Effect[] = [
  e('pop-3d', '3D pop', 'Around you', 'You push forward, the room pulls back', 'Leaning into the main point.', 3.5, [], { strength: 'Push' }),
  e('word-ring', 'Word ring', 'Around you', 'Your words circle you in 3D', 'A show name, a schedule or a short phrase the speaker says.', 4, [text('word', 'Words')], { needs: ['word'] }),
  e('screens', 'Screens behind you', 'Around you', 'Your screenshots float in depth', 'Talking about an app or a site. Only the person\'s own screenshots from assets/ in content.images.', 4.5, [{ key: 'images', label: 'Screenshots', kind: 'images' }], { needs: ['images'] }),
  e('comment-rise', 'Comments behind you', 'Around you', 'Real comments rise behind you', 'Answering viewers. Only exact comments the person gave you, one per line as "name: comment": never write one yourself.', 5, [lines('comments', 'Comments', 'name: their comment, one per line')], { needs: ['comments'] }),
  e('doodles', 'Doodles', 'Around you', 'Hand-drawn circle, arrows and notes', 'A playful pointer at yourself or something beside you.', 4, [text('note', 'Top note', 'that\'s me'), text('second', 'Lower note')]),
  e('voice-aura', 'Voice aura', 'Around you', 'A glow pulses with each word', 'An intense or emotional line.', 3.5, [{ key: 'colour', label: 'Colour', kind: 'colour' }], { strength: 'Glow' }),
  e('window-light', 'Window light', 'Around you', 'Late sun drifts across the room', 'A calm or personal moment.', 4.5, [], { strength: 'Sun' }),
  e('quote-behind', 'Quote behind you', 'Around you', 'Your line set large behind you', 'The one sentence worth remembering, in the speaker\'s words. The last line is highlighted.', 4, [lines('lines', 'Lines', 'Up to four short lines')], { needs: ['lines'] }),
  e('glass-chart', 'Glass chart', 'Around you', 'A fine chart on glass behind you', 'Growth or change over time. Only figures the speaker said or gave you. content.points is a list like ["Jan | 1,240","Dec | 12,400"], two to six, oldest first.', 5, [text('title', 'Title', 'Followers'), lines('points', 'Figures', 'One per line: Jan | 1,240. Up to six')], { needs: ['points'] }),
  e('big-number', 'Giant number', 'Around you', 'One huge figure behind your head', 'The one number that matters. Only a figure the speaker said or gave you. content.value is the figure as written, like "12.4k".', 4, [text('value', 'Number', '12.4k'), text('label', 'What it is')], { needs: ['value'] }),
  e('fine-bars', 'Fine bars', 'Around you', 'Hairline bars rise to your figure', 'Steady growth. Only figures the speaker said or gave you. content.points is a list like ["Jan | 1,240","Dec | 12,400"], two to six, oldest first.', 4.5, [text('title', 'Title', 'Monthly revenue'), lines('points', 'Figures', 'One per line: Jan | 1,240. Up to six')], { needs: ['points'] }),
  e('before-after', 'Before and after', 'Around you', 'Small number, line, big number', 'A change between two moments. Only figures the speaker said or gave you. content.points is a list like ["Jan | 1,240","Dec | 12,400"], two to six, oldest first.', 4.5, [lines('points', 'Figures', 'One per line: Jan | 1,240. Up to six')], { needs: ['points'] }),
];

export const EFFECTS: Effect[] = [
  e('checklist', 'Checklist', 'Cards', 'Items tick as you say them', 'The speaker lists steps, tips or things to have. content.at holds the second inside the effect when each item is said.', 6, [text('title', 'Title'), lines('items', 'Items', 'One per line, up to five')], { needs: ['items'] }),
  e('comment', 'Comment', 'Cards', 'The comment sheet, with your reply', 'The speaker answers a real comment. Only with the exact comment the person gave you: never write one yourself.', 6, [text('viewer', 'Who commented'), text('comment', 'Their comment', 'Paste the real one'), text('reply', 'Your reply'), text('likes', 'Likes', 'Leave empty to hide'), ...WHO], { needs: ['viewer', 'comment'] }),
  e('notes', 'Notes', 'Cards', 'A note types itself', 'The speaker shares a short written list, script or reminder.', 6, [text('title', 'Title'), lines('lines', 'Lines', 'Up to six')], { needs: ['lines'] }),
  e('follow', 'Follow card', 'Cards', 'Your profile, button taps', 'The speaker asks for the follow, usually near the end.', 4.5, [...WHO, profile('name', 'Name'), profile('bio', 'Bio'), text('followers', 'Followers', 'Leave empty to hide')], { needs: ['username'] }),
  e('flight-map', 'Flight map', 'Cards', 'A 3D globe flies your route', 'The speaker moves, travels or compares two places by name.', 5.5, [{ key: 'from', label: 'From', kind: 'city' }, { key: 'to', label: 'To', kind: 'city' }], { needs: ['from', 'to'] }),
  e('liquid-glass', 'Liquid glass', 'Cards', 'Glass that bends the picture', 'A light call to follow or a teaser, over footage.', 5, [...WHO, text('line', 'Second line')]),
  ...SOCIAL,
  ...TRICKS,
  ...AROUND,
  e('spotlight', 'Spotlight', 'Around you', 'Room dims, you stay lit', 'The one line that matters most.', 3.5, [], { strength: 'Darkness' }),
  e('depth-room', 'Depth room', 'Scene', 'You in a soft, out-of-focus room', 'A talking shot lifted off a flat or busy wall, with an optional title behind the head. content.images may hold one picture of a room with nobody in it, from assets/; without it their own room is thrown out of focus. content.line is a small line, content.word the big words.', 4, [{ key: 'images', label: 'Room picture', kind: 'images', max: 1 }, text('line', 'Small line'), text('word', 'Big words')], { strength: 'Blur' }),
  e('behind-text', 'Behind text', 'Around you', 'Huge word behind your head', 'Naming the topic or the single key word.', 3.5, [text('word', 'Word')], { strength: 'Size' }),
  e('glass-widgets', 'Glass widgets', 'Around you', 'Frosted cards behind your head', 'The speaker says real numbers. Use only numbers they said or gave you.', 5, [lines('items', 'Cards', 'Number | what it is, one per line, up to three')], { needs: ['items'] }),
  e('orbit', 'Orbit', 'Around you', 'Pictures and icons circle you', 'Several tools, apps or products are named. Put their pictures from assets/ in content.images.', 5, [{ key: 'images', label: 'Pictures', kind: 'images' }], { strength: 'Width' }),
  e('silk-ribbon', 'Silk ribbon', 'Around you', 'Ribbon winds around you', 'A reveal or a celebratory beat.', 4.5, [{ key: 'hue', label: 'Colour', kind: 'hue' }], { strength: 'Thickness' }),
  e('colour-pop', 'Colour pop', 'Around you', 'You in colour, room grey', 'A turn in the story, a "but then".', 3.5, [], { strength: 'Grey' }),
  e('sticker', 'Sticker', 'Around you', 'White cut-out edge around you', 'A playful aside.', 3, [], { strength: 'Edge' }),
  e('paper-world', 'Paper world', 'Around you', 'You as a paper cut-out', 'Telling a story from the past.', 4, [], { strength: 'Edge' }),
  e('select-box', 'Select box', 'Around you', 'Design-tool box grabs you', 'Pointing at yourself or one thing on screen.', 3.5, [text('label', 'Label')]),
  e('wall-captions', 'Wall captions', 'Scene', 'Words sit on the wall', 'One strong sentence, only when the camera is still and a plain wall is behind.', 4, [lines('lines', 'Lines', 'Up to four short lines')], { needs: ['lines'] }),
  e('disappear', 'Disappear', 'Scene', 'You dissolve out of the room', 'The last beat before a cut. Looks best with a photo of the empty room.', 3.5, [{ key: 'plate', label: 'Empty room photo', kind: 'image', hint: 'Same camera, nobody in it' }]),
  e('dolly-zoom', 'Dolly zoom', 'Scene', 'Room stretches, you stay', 'A moment of realisation. Looks best with a photo of the empty room.', 3.5, [{ key: 'plate', label: 'Empty room photo', kind: 'image', hint: 'Same camera, nobody in it' }], { strength: 'Pull' }),
  ...PAPER,
  ...PACK,
  ...BACKGROUNDS,
];

export const effect = (id: string) => {
  const found = EFFECTS.find((x) => x.id === id);
  if (!found) throw new Error(`effect must be one of ${EFFECTS.map((x) => x.id).join(', ')}`);
  return found;
};

export interface City { name: string; lat: number; lon: number }
const AT: Record<string, [number, number]> = {
  Ahmedabad: [23.03, 72.58], Amsterdam: [52.37, 4.9], Athens: [37.98, 23.73], Auckland: [-36.85, 174.76], Austin: [30.27, -97.74], Bali: [-8.65, 115.22], Bangkok: [13.76, 100.5], Barcelona: [41.39, 2.17], Beijing: [39.9, 116.41], Bengaluru: [12.97, 77.59], Berlin: [52.52, 13.41], Bogota: [4.71, -74.07], Boston: [42.36, -71.06], 'Buenos Aires': [-34.6, -58.38], Cairo: [30.04, 31.24], 'Cape Town': [-33.92, 18.42], Chennai: [13.08, 80.27], Chicago: [41.88, -87.63], Coimbatore: [11.02, 76.96], Colombo: [6.93, 79.85], Copenhagen: [55.68, 12.57], Delhi: [28.61, 77.21], Denver: [39.74, -104.99], Dhaka: [23.81, 90.41], Doha: [25.29, 51.53], Dubai: [25.2, 55.27], Dublin: [53.35, -6.26], Goa: [15.3, 74.12], 'Hong Kong': [22.32, 114.17], Hyderabad: [17.39, 78.49], Istanbul: [41.01, 28.98], Jakarta: [-6.21, 106.85], Johannesburg: [-26.2, 28.05], Karachi: [24.86, 67.0], Kathmandu: [27.72, 85.32], Kochi: [9.93, 76.27], Kolkata: [22.57, 88.36], 'Kuala Lumpur': [3.14, 101.69], Lagos: [6.52, 3.38], Lima: [-12.05, -77.04], Lisbon: [38.72, -9.14], London: [51.51, -0.13], 'Los Angeles': [34.05, -118.24], Madrid: [40.42, -3.7], Madurai: [9.93, 78.12], Manila: [14.6, 120.98], Melbourne: [-37.81, 144.96], 'Mexico City': [19.43, -99.13], Miami: [25.76, -80.19], Milan: [45.46, 9.19], Moscow: [55.76, 37.62], Mumbai: [19.08, 72.88], Nairobi: [-1.29, 36.82], 'New York': [40.71, -74.0], Oslo: [59.91, 10.75], Paris: [48.86, 2.35], Pune: [18.52, 73.86], Riyadh: [24.71, 46.68], 'Rio de Janeiro': [-22.91, -43.17], Rome: [41.9, 12.5], 'San Francisco': [37.77, -122.42], Santiago: [-33.45, -70.67], 'Sao Paulo': [-23.55, -46.63], Seattle: [47.61, -122.33], Seoul: [37.57, 126.98], Shanghai: [31.23, 121.47], Singapore: [1.35, 103.82], Stockholm: [59.33, 18.07], Sydney: [-33.87, 151.21], Taipei: [25.03, 121.57], 'Tel Aviv': [32.09, 34.78], Tokyo: [35.68, 139.69], Toronto: [43.65, -79.38], Vancouver: [49.28, -123.12], Vienna: [48.21, 16.37], Warsaw: [52.23, 21.01], Zurich: [47.38, 8.54],
};
export const CITIES = Object.keys(AT);

/** A place by name, or any place given with its position. */
export function city(value: unknown): City | undefined {
  if (typeof value === 'string') {
    const name = CITIES.find((c) => c.toLowerCase() === value.trim().toLowerCase());
    return name ? { name, lat: AT[name][0], lon: AT[name][1] } : undefined;
  }
  const v = (value ?? {}) as Record<string, unknown>;
  const lat = Number(v.lat), lon = Number(v.lon), name = String(v.name ?? '').trim().slice(0, 40);
  return name && Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { name, lat, lon } : undefined;
}

/** Glass cards stay in the "/" menu for the person, but an agent never reaches for them on its own. */
export const GLASS = new Set(['yt-glass', 'comment-glass', 'glass-chart', 'liquid-glass', 'glass-widgets']);
