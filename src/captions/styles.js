/* Caption styles, drawn on a canvas as a pure function of time, so the editor and the export match.
 * Each style is a stack of lines measured on a 600x336 stage; any words can be put in them. */
(() => {
  // A font is [family stack, weight, italic]. A paid family comes first and is used when it is installed.
  const FONTS = {
    cond: ['Anton', 400], cond2i: ['Anton', 400], tall: ['Anton', 400],
    sans400: ['"Inter Variable"', 400], sans500: ['"Inter Variable"', 500], sans600: ['"Inter Variable"', 600], sans700: ['"Inter Variable"', 700], sans800: ['"Inter Variable"', 800], sans900: ['"Inter Variable"', 900], sans900i: ['"Inter Variable"', 900, true],
    geo300: ['Montserrat', 300], geo800: ['Montserrat', 800], geo900i: ['Montserrat', 900, true],
    round800: ['Poppins', 800], round800i: ['Poppins', 800, true],
    select: ['Onest', 700], neo400: ['Outfit', 400], neo600: ['Outfit', 600], neo700: ['Outfit', 700],
    serif: ['"Instrument Serif"', 400, true], tallserif: ['"Instrument Serif"', 400], narrow: ['"Roboto Condensed"', 700], playfair: ['"Playfair Display"', 500, true],
    pen: ['Caveat', 600], hand: ['Caveat', 700], brush: ['"Caveat Brush"', 400], marker: ['"Gochi Hand"', 400], chalk: ['Boogaloo', 400],
    script: ['"Playlist Script", Playlist, Damion', 400], horror: ['Aftersick, "Aftersick DEMO", "Permanent Marker"', 400], fat: ['Knewave', 400],
    ivy: ['"IvyPresto Display", "Ivy Presto Display", "Instrument Serif"', 400, true], switzer: ['Switzer, "Inter Variable"', 500],
    shadows: ['"Shadows Into Light"', 400], tempting: ['Tempting, Damion', 400], mea: ['"Mea Culpa"', 400],
    druk: ['"Druk Wide Bold", "Druk Wide", "Druk Wide Trial", Anton', 700], helvetica: ['"Helvetica Neue", Helvetica, Arial', 400], helveticaMedium: ['"Helvetica Neue", Helvetica, Arial', 500], helveticaBold: ['"Helvetica Neue", Helvetica, Arial', 700],
  };
  const STYLES = /*styles*/[
    {"id":"ice-signature","name":"Ice signature","lines":[{"font":"cond","x":299.2,"y":199.5,"w":367.5,"h":93.5,"sample":"WANT THIS","fill":{"h":["#00b2f4","#00b2f4","#a8e6ff","#00b2f4"]},"rim":1,"in":"vslide","k":0.875},{"font":"pen","x":309.8,"y":233.1,"w":378.0,"h":42.9,"sample":"Smooth Captions?","fill":"#ffffff","shade":"#3a0008","d":0.1,"in":"track","k":1.043}]},
    {"id":"ice-impact","name":"Ice impact","lines":[{"font":"sans600","x":299.4,"y":131.2,"w":386.4,"h":25.2,"sample":"Start collecting ideas for","fill":"#ffffff","in":"arc","k":0.988},{"font":"cond","x":302.5,"y":224.7,"w":325.5,"h":84.0,"sample":"EDITING","fill":{"h":["#00bdf2","#00bdf2","#8fe6fa","#00bdf2"]},"skew":0.22,"rim":1,"in":"fade","k":1.228}]},
    {"id":"red-presets","name":"Red presets","lines":[{"font":"geo300","x":300.0,"y":126.0,"w":278.2,"h":25.2,"sample":"Edit your videos","fill":"#ffffff","in":"track","k":1.044},{"font":"geo900i","x":299.5,"y":202.7,"w":346.5,"h":66.2,"sample":"FASTER","fill":{"h":["#d9262c","#e98a8a","#d9262c"]},"rim":1,"in":"fade","k":0.904},{"font":"geo300","x":297.9,"y":234.2,"w":196.3,"h":24.2,"sample":"with presets","fill":"#ffffff","d":0.2,"in":"type","k":0.996}]},
    {"id":"violet-hours","name":"Violet hours","lines":[{"font":"geo300","x":300.1,"y":157.5,"w":221.6,"h":37.8,"sample":"It usually","fill":"#ffffff","ls":-0.04,"in":"tumble","k":1.09},{"font":"sans700","x":299.6,"y":212.1,"w":357.0,"h":52.5,"sample":"Takes hours","fill":{"h":["#7a12f0","#c39bf7","#7a12f0"]},"ls":-0.07,"rim":1,"in":"tumble","k":0.955}]},
    {"id":"select-box","name":"Text select","lines":[{"font":"select","x":299.8,"y":204.3,"w":362.2,"h":72.5,"sample":"Highlight","fill":"#ffffff","ls":-0.045,"in":"type","k":0.958}],"box":{"kind":"select","at":[111,117,378,100],"colour":"#0018ee","handle":"#00c4ff"}},
    {"id":"red-alert","name":"Red alert","lines":[{"font":"cond","x":299.4,"y":166.5,"w":378.0,"h":80.9,"sample":"DON'T LOSE","fill":{"h":["#d60f17","#ee4a4e","#d60f17"]},"skew":0.2,"rim":1,"glow":["#ff2a2a",14],"in":"fromLeft","k":0.994},{"font":"cond","x":298.3,"y":253.7,"w":350.7,"h":79.8,"sample":"THIS VIDEO","fill":"#ffffff","glow":["#ffffff",16],"in":"fromRight","k":0.976}]},
    {"id":"green-grow","name":"Green grow","lines":[{"font":"geo300","x":299.5,"y":128.7,"w":214.2,"h":23.1,"sample":"GROW YOUR","fill":"#ffffff","in":"arc","k":0.989},{"font":"cond","x":298.4,"y":227.4,"w":365.4,"h":91.4,"sample":"BUSINESS","fill":{"v":["#22ff00","#22e800","#0a7a00"]},"skew":0.2,"rim":1,"shine":1,"in":"spread","k":0.998}]},
    {"id":"neon-serif","name":"Neon serif","voice":1,"lines":[{"font":"sans500","x":300,"y":146,"h":17,"sample":"I think the most","fill":"#ffffff","ls":-0.03,"shade":"rgba(0,0,0,.35)","anchor":"start","ax":0.1,"in":"wordRise"},{"font":"serif","x":300,"y":200,"h":50,"sample":"powerful","fill":{"v":["#eef79a","#d8fc44","#aefc1c"]},"bold":2.2,"glow":["#9cff1a",11],"in":"focus"},{"font":"sans500","x":300,"y":222,"h":15,"sample":"Purpose","fill":"#ffffff","ls":-0.03,"shade":"rgba(0,0,0,.35)","anchor":"end","ax":-0.12,"in":"wordRise"}],"own":true},
    {"id":"neon-select","name":"Neon serif, selected","voice":1,"box":{"kind":"selection","colour":"rgba(156,255,90,.55)","handle":"#ffffff"},"lines":[{"font":"sans500","x":300,"y":146,"h":17,"sample":"I think the most","fill":"#ffffff","ls":-0.03,"shade":"rgba(0,0,0,.35)","anchor":"start","ax":0.1,"in":"wordRise"},{"font":"serif","x":300,"y":200,"h":50,"sample":"powerful","fill":{"v":["#eef79a","#d8fc44","#aefc1c"]},"bold":2.2,"glow":["#9cff1a",11],"in":"focus"},{"font":"sans500","x":300,"y":222,"h":15,"sample":"Purpose","fill":"#ffffff","ls":-0.03,"shade":"rgba(0,0,0,.35)","anchor":"end","ax":-0.12,"in":"wordRise"}],"own":true},
    {"id":"neon-number","name":"Neon number","voice":1,"lines":[{"font":"sans500","x":300,"y":150,"h":17,"sample":"and it can get","fill":"#ffffff","ls":-0.03,"shade":"rgba(0,0,0,.35)","in":"wordRise"},{"font":"sans900i","x":300,"y":200,"h":40,"sample":"$10,000","fill":{"v":["#eef79a","#d8fc44","#aefc1c"]},"ls":-0.03,"glow":["#9cff1a",12],"count":1,"in":"focus"},{"font":"sans500","x":300,"y":226,"h":16,"sample":"for millions of people","fill":"#ffffff","ls":-0.03,"shade":"rgba(0,0,0,.35)","in":"wordRise"}],"own":true},
    {"id":"trail-strip","name":"Paper strips","voice":1,"lines":[{"font":"narrow","x":300,"y":164,"h":22,"sample":"What it actually","fill":"#17181c","strip":{"fill":"#f3f3ef","tilt":-0.022},"in":"wipe"},{"font":"cond","x":300,"y":220,"h":38,"sample":"Costs you","fill":"#17181c","strip":{"fill":"#f3f3ef","tilt":0.014},"in":"wipe"}],"own":true},
    {"id":"trail-circle","name":"Paper strips, circled","voice":1,"lines":[{"font":"narrow","x":300,"y":112,"h":20,"sample":"and most importantly","fill":"#17181c","strip":{"fill":"#f3f3ef","tilt":-0.02},"in":"wipe"},{"font":"cond","x":300,"y":214,"h":56,"sample":"Time","fill":"#17181c","strip":{"fill":"#f3f3ef","tilt":0.012},"ring":"#2447e0","in":"focus"},{"font":"hand","x":300,"y":262,"h":24,"sample":"your own","fill":"#ffffff","shade":"rgba(0,0,0,.6)","in":"wipe"}],"own":true},
    {"id":"trail-stamp","name":"Rubber stamp","voice":1,"lines":[{"font":"narrow","x":300,"y":148,"h":21,"sample":"is not making you","fill":"#17181c","strip":{"fill":"#f3f3ef","tilt":-0.018},"in":"wipe"},{"font":"cond","x":300,"y":238,"h":52,"sample":"$75","fill":"#c42b1c","stamp":"#c42b1c","rot":-0.07,"in":"stamp"}],"own":true},
    {"id":"trail-receipt","name":"Receipt","voice":1,"box":{"kind":"receipt","paper":"#f3f3ef","pen":"#2447e0"},"lines":[{"font":"cond","x":300,"y":76,"h":34,"sample":"$75 facial","fill":"#17181c","in":"wipe"},{"font":"narrow","x":300,"y":122,"h":21,"sample":"disposables","fill":"#17181c","in":"wipe"},{"font":"narrow","x":300,"y":160,"h":21,"sample":"disposables","fill":"#17181c","in":"wipe"},{"font":"narrow","x":300,"y":198,"h":21,"sample":"processing fees","fill":"#17181c","in":"wipe"},{"font":"narrow","x":300,"y":236,"h":21,"sample":"disposables","fill":"#17181c","in":"wipe"},{"font":"narrow","x":300,"y":274,"h":21,"sample":"overhead","fill":"#17181c","in":"wipe"}],"own":true},
    {"id":"lime-glow","name":"Lime glow","voice":1,"lines":[{"font":"geo800","x":300,"y":150,"h":22,"sample":"If the","fill":"#ffffff","ls":-0.045,"shade":"rgba(0,0,0,.45)","anchor":"start","ax":0.14,"in":"wordRise"},{"font":"geo800","x":300,"y":206,"h":60,"sample":"Prospects","fill":{"v":["#f3ff9c","#e0fd55","#c8f02c"]},"ls":-0.05,"glow":["#c8ff24",12],"in":"focus"},{"font":"geo800","x":300,"y":243,"h":22,"sample":"meet you","fill":"#ffffff","ls":-0.045,"shade":"rgba(0,0,0,.45)","anchor":"end","ax":-0.08,"in":"wordRise"}],"own":true},
    {"id":"lime-glow-fill","name":"Lime glow fill","voice":1,"lines":[{"font":"geo800","x":300,"y":150,"h":22,"sample":"even if","fill":"#ffffff","ls":-0.045,"shade":"rgba(0,0,0,.45)","anchor":"start","ax":0.14,"in":"wordRise"},{"font":"geo800","x":300,"y":206,"h":60,"sample":"You record","fill":{"v":["#f3ff9c","#e0fd55","#c8f02c"]},"ls":-0.05,"glow":["#c8ff24",12],"karaoke":"rgba(255,255,255,.9)","in":"focus"},{"font":"geo800","x":300,"y":243,"h":22,"sample":"you are unsure","fill":"#ffffff","ls":-0.045,"shade":"rgba(0,0,0,.45)","anchor":"end","ax":-0.08,"in":"wordRise"}],"own":true},
    {"id":"drag-orange","name":"Orange doodle","lines":[{"font":"geo800","x":298.5,"y":135.0,"w":260.4,"h":50.4,"sample":"Simply","fill":"#ffffff","in":"tumble","k":0.944},{"font":"marker","x":298.5,"y":206.4,"w":417.9,"h":63.3,"sample":"Drag & Drop","fill":{"h":["#ff9500","#ffb74a","#ff9500"]},"d":0.1,"rim":1,"in":"tumble","k":0.938},{"font":"geo800","x":354.7,"y":254.7,"w":169.1,"h":35.7,"sample":"Presets","fill":"#ffffff","d":0.2,"in":"tumble","k":0.83}]},
    {"id":"super-smooth","name":"Super smooth","lines":[{"font":"sans900","x":300.8,"y":181.9,"w":376.9,"h":87.2,"sample":"Super","fill":"#ffffff","ls":-0.03,"in":"drop","k":1.118},{"font":"serif","x":301.4,"y":241.7,"w":346.5,"h":77.7,"sample":"Smooth","fill":"#00cfff","bold":3.4,"shade":"#000000","in":"drop","k":1.207}]},
    {"id":"hook-red","name":"Hook","lines":[{"font":"cond","x":300.4,"y":188.2,"w":390.6,"h":71.4,"sample":"HOOK ANYONE","fill":{"v":["#ff1010","#ee0a0a","#4a0000"]},"skew":0.2,"rim":1,"in":"vslide","k":0.948},{"font":"tall","x":300.9,"y":226.0,"w":408.5,"h":32.6,"sample":"JUST LIKE THAT","fill":"#ffffff","spread":1,"d":0.3,"in":"fade"}]},
    {"id":"violet-editing","name":"Violet editing","lines":[{"font":"geo300","x":209.7,"y":118.9,"w":194.2,"h":25.2,"sample":"This is your","fill":"#ffffff","in":"fade","k":1.054},{"font":"sans800","x":300.0,"y":205.0,"w":339.2,"h":69.3,"sample":"EDITING","fill":{"h":["#5a28f5","#a58cff","#5a28f5"]},"ls":-0.04,"rim":1,"in":"tumble","k":0.945},{"font":"geo300","x":375.6,"y":243.8,"w":78.8,"h":25.2,"sample":"style","fill":"#ffffff","d":0.15,"in":"fade","k":1.041}]},
    {"id":"yellow-better","name":"Yellow better","lines":[{"font":"sans800","x":299.6,"y":131.5,"w":189.0,"h":42.0,"sample":"Simply","fill":"#ffffff","ls":-0.05,"in":"zoom","k":1.116},{"font":"chalk","x":298.5,"y":252.2,"w":354.9,"h":96.7,"sample":"BETTER","fill":"#ffdf00","bold":3,"in":"zoom","k":0.97}]},
    {"id":"dream-script","name":"Dream script","lines":[{"font":"script","x":313.4,"y":186.7,"w":364.4,"h":84.2,"sample":"Dreams","fill":"#00b7ff","rim":1,"in":"slideRight","k":1.067},{"font":"sans900","x":339.7,"y":221.3,"w":274.1,"h":26.2,"sample":"must come true","fill":"#ffffff","ls":-0.05,"d":0.08,"in":"slideRight","k":0.99}]},
    {"id":"shine-blue","name":"Blue shine","lines":[{"font":"sans800","x":299.4,"y":196.1,"w":394.8,"h":54.6,"sample":"Shine Effect","fill":"#00bfff","ls":-0.04,"shine":1,"in":"vslide","k":1.018}]},
    {"id":"flames","name":"Flames","lines":[{"font":"cond","x":297.4,"y":237.1,"w":346.5,"h":114.5,"sample":"FLAMES","fill":{"h":["#ff3d00","#ff3d00","#ff8a00","#ff3d00"]},"skew":0.2,"rim":1,"glow":["#ff3000",34],"in":"vslide","k":0.905}]},
    {"id":"neon-captions","name":"Neon blue","lines":[{"font":"geo300","x":300.1,"y":146.8,"w":349.7,"h":36.8,"sample":"Best animated","fill":"#ffffff","ls":-0.03,"glow":["#ffffff",10],"in":"streak","k":1.021},{"font":"hand","x":310.6,"y":223.4,"w":242.6,"h":59.9,"sample":"Captions","fill":"#16d4ff","glow":["#00bfff",26],"in":"vslide","k":0.952}]},
    {"id":"easy-blue","name":"Blue marker","lines":[{"font":"sans500","x":299.8,"y":147.4,"w":414.8,"h":52.5,"sample":"Video Editing","fill":"#ffffff","ls":-0.06,"in":"tumble","k":1.079},{"font":"marker","x":304.5,"y":222.0,"w":252.0,"h":50.8,"sample":"Is Easy","fill":"#00a2f0","bold":2,"rim":1,"in":"tumble","k":0.856}]},
    {"id":"quote-glow","name":"Quote glow","lines":[{"font":"sans800","x":292.0,"y":156.9,"w":363.3,"h":58.8,"sample":"Comment","fill":"#ffffff","ls":-0.06,"glow":["#ffffff",18],"in":"tumble","k":1.032},{"font":"serif","x":304.6,"y":219.9,"w":312.9,"h":65.1,"sample":"\"Plugs\"","fill":"#00d8ff","bold":3.4,"glow":["#00bfff",22],"in":"tumble","k":1.366}]},
    {"id":"ignored-blue","name":"Blue statement","lines":[{"font":"sans500","x":217.0,"y":129.6,"w":118.7,"h":39.9,"sample":"Being","fill":"#ffffff","ls":-0.05,"in":"type","k":0.913},{"font":"sans800","x":299.5,"y":204.1,"w":375.9,"h":73.5,"sample":"Ignored","fill":{"h":["#008cff","#8fd2f5","#008cff"]},"ls":-0.05,"rim":1,"in":"arc","k":1.076},{"font":"sans500","x":328.9,"y":238.8,"w":237.3,"h":24.2,"sample":"as a video editor","fill":"#ffffff","ls":-0.04,"d":0.1,"in":"track","k":1.03}]},
    {"id":"trending-pink","name":"Pink trend","lines":[{"font":"sans500","x":298.0,"y":156.9,"w":322.4,"h":60.9,"sample":"Trending","fill":"#ffffff","ls":-0.05,"in":"tumble","k":1.043},{"font":"brush","x":312.7,"y":232.5,"w":362.2,"h":76.7,"sample":"Captions","fill":"#ffb0e8","rim":1,"in":"tumble","k":1.005}]},
    {"id":"lime-stack","name":"Lime stack","lines":[{"font":"round800i","x":299.2,"y":162.8,"w":346.5,"h":37.8,"sample":"Smooth style","fill":"#ffffff","ls":-0.06,"in":"tumble","k":1.107},{"font":"round800","x":299.2,"y":213.2,"w":298.2,"h":50.4,"sample":"Captions","fill":"#b7ff00","ls":-0.05,"shade":"#000000","in":"reveal","k":1.112}]},
    {"id":"dashed-select","name":"Dashed select","lines":[{"font":"neo400","x":299.4,"y":195.3,"w":396.9,"h":60.9,"sample":"Highlight 2","fill":"#ffffff","in":"reveal","k":0.982}],"box":{"kind":"dashed","at":[84,112,432,112],"colour":"#ff0000"}},
    {"id":"new-styles","name":"Gold over white","lines":[{"font":"geo800","x":308.4,"y":175.3,"w":353.9,"h":109.2,"sample":"New","fill":"#ffffff","ls":-0.05,"in":"tumble","k":1.011},{"font":"brush","x":317.8,"y":236.2,"w":288.8,"h":92.9,"sample":"Styles","fill":"#f2c60c","shade":"#000000","in":"tumble","k":0.939}]},
    {"id":"money","name":"Money","lines":[{"font":"sans400","x":299.0,"y":157.5,"w":223.7,"h":22.1,"sample":"Let's make some","fill":"#ffffff","ls":-0.04,"in":"streak","k":0.996},{"font":"cond2i","x":301.1,"y":233.1,"w":301.4,"h":63.0,"sample":"money","fill":"#14f500","skew":0.2,"in":"arc","k":1.31}],"behind":{"text":"$$$","at":[100,79,397,192],"colour":"#7ed321"}},
    {"id":"super-gold","name":"Super gold","lines":[{"font":"geo800","x":304.5,"y":182.3,"w":388.5,"h":92.4,"sample":"Super","fill":"#ffffff","ls":-0.04,"in":"tumble","k":1.028},{"font":"brush","x":312.4,"y":237.9,"w":456.8,"h":98.6,"sample":"Captions","fill":"#f2c60c","shade":"#000000","in":"tumble","k":0.986}]},
    {"id":"shine-green","name":"Green glow","lines":[{"font":"sans900","x":298.8,"y":219.0,"w":347.6,"h":104.0,"sample":"Shine","fill":"#25ff0a","ls":-0.04,"glow":["#1ee000",24],"shine":1,"in":"fade","k":0.979}]},
    {"id":"content-violet","name":"Violet sandwich","lines":[{"font":"sans700","x":299.5,"y":124.5,"w":300.3,"h":32.6,"sample":"If you're editing","fill":"#ffffff","ls":-0.04,"in":"fade","k":1.01},{"font":"sans700","x":303.7,"y":198.0,"w":348.6,"h":58.8,"sample":"CONTENT","fill":"#a93cff","ls":-0.06,"rim":1,"in":"tumble","k":0.959},{"font":"sans700","x":307.3,"y":246.3,"w":217.4,"h":34.6,"sample":"watch this!","fill":"#ffffff","ls":-0.04,"d":0.1,"in":"fade","k":0.974}]},
    {"id":"big-number","name":"Big number","lines":[{"font":"neo700","x":165.7,"y":261.0,"w":131.2,"h":182.7,"sample":"3","fill":"#00ccff","in":"fade","k":0.907},{"font":"sans700","x":356.3,"y":193.8,"w":239.4,"h":44.1,"sample":"Seconds","fill":"#00ccff","ls":-0.05,"d":0.08,"in":"fade","k":1.022},{"font":"marker","x":361.5,"y":233.7,"w":243.6,"h":33.1,"sample":"hook formula","fill":"#ffffff","shade":"#000000","d":0.16,"in":"fade","k":0.939}]},
    {"id":"clean-yellow","name":"Clean yellow","lines":[{"font":"cond","x":302.9,"y":193.4,"w":339.2,"h":89.2,"sample":"CLEAN TEXT","fill":"#ffffff","ls":-0.03,"in":"vslide","k":0.848},{"font":"marker","x":300.8,"y":238.6,"w":347.6,"h":48.7,"sample":"Animations","fill":"#fff200","bold":1.6,"shade":"#000000","d":0.12,"in":"vslide","k":0.962}]},
    {"id":"clean-gold","name":"Clean gold","lines":[{"font":"sans500","x":206.4,"y":116.8,"w":122.9,"h":18.9,"sample":"Start using","fill":"#ffffff","ls":-0.04,"in":"tumble","k":1.038},{"font":"cond","x":302.0,"y":208.1,"w":347.6,"h":77.7,"sample":"CLEAN TEXT","fill":{"h":["#ffa800","#ffd98a","#ffa800","#ffa800"]},"rim":1,"in":"vslide","k":0.926},{"font":"sans500","x":401.7,"y":237.5,"w":127.1,"h":18.9,"sample":"animations","fill":"#ffffff","ls":-0.04,"in":"tumble","k":1.058}]},
    {"id":"editorial-gold","name":"Editorial gold","lines":[{"font":"serif","x":303.7,"y":192.4,"w":333.9,"h":93.5,"sample":"Editing","fill":"#ffcc00","bold":3,"in":"swing","k":0.993},{"font":"sans400","x":300.5,"y":247.0,"w":348.6,"h":23.1,"sample":"Is So Easy","fill":"#ffffff","spread":1,"ls":-0.04,"d":0.35,"in":"fade"}]},
    {"id":"strike-red","name":"Struck out","lines":[{"font":"neo600","x":299.6,"y":194.5,"w":472.5,"h":54.6,"sample":"This is wrong!","fill":"#fff1ee","glow":["#ffd9d0",20],"in":"type","k":1.022}],"box":{"kind":"strike","at":[56,164,487,10],"colour":"#e00000"}},
    {"id":"fancy-gold","name":"Fancy script","lines":[{"font":"cond","x":300.3,"y":190.9,"w":249.9,"h":87.2,"sample":"FANCY","fill":"#ffffff","in":"rise","k":1.083},{"font":"pen","x":303.4,"y":236.0,"w":380.1,"h":73.0,"sample":"Animation","fill":"#ffcf0d","shade":"#000000","in":"rise","k":1.023}]},
    {"id":"scary","name":"Scary","lines":[{"font":"horror","x":307.2,"y":204.5,"w":372.8,"h":94.1,"sample":"SCARY","fill":"#f50000","skew":0.15,"rot":-0.05,"in":"drop","k":0.974},{"font":"marker","x":306.2,"y":246.5,"w":206.9,"h":37.6,"sample":"Captions","fill":"#ffffff","shade":"#000000","in":"type","k":0.941}]},
    {"id":"super-glow","name":"Red glow","lines":[{"font":"geo300","x":299.5,"y":117.4,"w":121.8,"h":27.3,"sample":"Super","fill":"#ffffff","glow":["#ffffff",14],"in":"track","k":1.068},{"font":"fat","x":300.0,"y":201.4,"w":337.1,"h":78.8,"sample":"GLOW","fill":"#ff1111","rim":1,"glow":["#ff0000",34],"in":"fade","k":1.337},{"font":"geo300","x":300.0,"y":249.7,"w":110.2,"h":27.3,"sample":"Effect","fill":"#ffffff","glow":["#ffffff",14],"d":0.15,"in":"track","k":1.048}]},
    {"id":"premium","name":"Premium","lines":[{"font":"serif","x":283.8,"y":215.0,"w":409.5,"h":83.0,"sample":"Premium","fill":"#ffa312","bold":2.6,"in":"swing","k":1.029}]},
    {"id":"metallic","name":"Metallic","lines":[{"font":"serif","x":302.9,"y":195.7,"w":349.7,"h":49.4,"sample":"Metallic Text","fill":{"v":["#ffffff","#e8e8e8","#8d8d8d"]},"bold":3.4,"ls":-0.02,"in":"tumble","k":1.304}]},
    {"id":"ivy-switzer","name":"IvyPresto + Switzer","lines":[{"x":300,"w":0,"font":"switzer","y":125,"h":24,"sample":"this is the","fill":"#ffffff","ls":-0.03,"in":"fade"},{"x":300,"w":0,"font":"ivy","y":215,"h":76,"sample":"Secret","fill":"#f3e9d8","in":"rise"}],"own":true},
    {"id":"shadows-tempting","name":"Shadows Into Light + Tempting","lines":[{"x":300,"w":0,"font":"shadows","y":130,"h":36,"sample":"a little","fill":"#ffffff","in":"type"},{"x":300,"w":0,"font":"tempting","y":222,"h":78,"sample":"Reminder","fill":"#ffd166","shade":"#000000","in":"reveal"}],"own":true},
    {"id":"inter-instrument","name":"Inter + Instrument italic","lines":[{"x":300,"w":0,"font":"sans600","y":145,"h":34,"sample":"make it feel","fill":"#ffffff","ls":-0.04,"in":"fade"},{"x":300,"w":0,"font":"serif","y":225,"h":66,"sample":"effortless","fill":"#ffffff","d":0.12,"in":"rise"}],"own":true},
    {"id":"inter-playfair","name":"Inter + Playfair italic","lines":[{"x":300,"w":0,"font":"sans600","y":145,"h":34,"sample":"make it feel","fill":"#ffffff","ls":-0.04,"in":"fade"},{"x":300,"w":0,"font":"playfair","y":225,"h":66,"sample":"effortless","fill":"#ffffff","d":0.12,"in":"rise"}],"own":true},
    {"id":"inter-stack","name":"Inter stack","lines":[{"x":300,"w":0,"font":"sans500","y":145,"h":34,"sample":"do I need a","fill":"#ffffff","ls":-0.045,"in":"fade"},{"x":300,"w":0,"font":"sans800","y":225,"h":66,"sample":"co-founder?","fill":"#ffffff","ls":-0.065,"d":0.12,"in":"rise"}],"own":true},
    {"id":"mea-culpa","name":"Mea Culpa","lines":[{"x":300,"w":0,"font":"mea","y":210,"h":100,"sample":"Beautiful","fill":"#fff4e6","glow":["#ffd9a8",18],"in":"reveal"}],"own":true},
    {"id":"druk-anton","name":"Druk Wide + Anton","lines":[{"x":300,"w":0,"font":"druk","y":150,"h":58,"sample":"STOP","fill":"#ffffff","in":"zoom"},{"x":300,"w":0,"font":"cond","y":232,"h":64,"sample":"SCROLLING NOW","fill":"#d8ff2f","d":0.1,"in":"vslide"}],"own":true},
    {"id":"playlist","name":"Playlist script","lines":[{"x":300,"w":0,"font":"script","y":200,"h":88.0,"sample":"Sunday notes","fill":"#ffffff","shade":"#000000","in":"reveal"}],"own":true},
    {"id":"aftersick","name":"Aftersick","lines":[{"x":300,"w":0,"font":"horror","y":205,"h":96.0,"sample":"NO WAY","fill":"#ff2424","in":"drop"}],"own":true},
    {"id":"helvetica","name":"Helvetica","lines":[{"x":300,"w":0,"font":"helvetica","y":148,"h":34,"sample":"the only thing","fill":"#ffffff","ls":-0.03,"in":"fade"},{"x":300,"w":0,"font":"helveticaBold","y":222,"h":62,"sample":"that matters.","fill":"#ffffff","ls":-0.03,"d":0.1,"in":"rise"}],"own":true},
    {"id":"white-gold","name":"White + gold","lines":[{"x":300,"w":0,"font":"sans600","h":34,"sample":"One","fill":"#ffffff","ls":-0.022,"shade":"rgba(0,0,0,.6)","in":"wipe","y":148},{"x":300,"w":0,"fill":"#ffcc1a","glow":["#ffbe14",12],"shade":"rgba(0,0,0,.65)","d":0.2,"font":"sans700","y":218,"h":52,"sample":"Editing Style","ls":-0.035,"in":"wipe"}],"own":true},
    {"id":"gold-script","name":"Inter + Tempting","lines":[{"x":300,"w":0,"font":"sans600","h":34,"sample":"Minimal and","fill":"#ffffff","ls":-0.022,"shade":"rgba(0,0,0,.6)","in":"wipe","y":140},{"x":300,"w":0,"fill":"#ffcc1a","glow":["#ffbe14",12],"shade":"rgba(0,0,0,.65)","d":0.2,"font":"tempting","y":236,"h":72,"sample":"Luxurious","ls":0.01,"in":"fade"}],"own":true}
  ]/*/styles*/;

  const clamp = (v) => Math.max(0, Math.min(1, v));
  const out = (p) => 1 - (1 - p) ** 3;
  const expo = (p) => (p >= 1 ? 1 : 1 - 2 ** (-10 * p));
  const bounced = (p) => 1 - Math.abs(Math.cos(p * Math.PI * 2.5)) * (1 - p) ** 2;
  const back = (p) => 1 + 2.2 * (p - 1) ** 3 + 1.2 * (p - 1) ** 2;
  const font = (key, size) => { const [family, weight, italic] = FONTS[key]; return `${italic ? 'italic ' : ''}${weight} ${size}px ${family}`; };

  /** Size and spacing that give the line its measured height, and shrink longer words to fit the frame. */
  function fit(g, line, text) {
    g.font = font(line.font, 100);
    g.letterSpacing = '0px';
    // Heights were measured to the tallest letter of the sample words, so that is what is matched.
    const cap = g.measureText(line.sample || 'H').actualBoundingBoxAscent || 70;
    let size = (line.h / cap) * 100, sx = line.k || 1;
    g.font = font(line.font, size);
    g.letterSpacing = `${(line.ls || 0) * size}px`;
    let width = g.measureText(text).width * sx;
    // Script swashes reach past the width the letters take, and a caption made bigger has less room.
    const m = g.measureText(text), ink = Math.max(width, ((m.actualBoundingBoxLeft || 0) + (m.actualBoundingBoxRight || 0)) * sx);
    // A line set off to one side has less room before it leaves the frame.
    const room = Math.min(540, 2 * Math.min(line.x, 600 - line.x) - 36 - (line.skew || 0) * line.h) / Math.max(1, line.zoom || 1);
    if (ink > room) { size *= room / ink; width *= room / ink; g.font = font(line.font, size); g.letterSpacing = `${(line.ls || 0) * size}px`; }
    return { size, sx, width, h: line.h * (size * cap / 100 / line.h) };
  }

  function paint(g, fill, x0, width, h) {
    if (typeof fill === 'string') return fill;
    const stops = fill.h || fill.v;
    const shade = fill.h ? g.createLinearGradient(x0, 0, x0 + width, 0) : g.createLinearGradient(0, -h, 0, h * 0.12);
    stops.forEach((c, i) => shade.addColorStop(i / (stops.length - 1), c));
    return shade;
  }

  /** One run of letters at the origin: glow, shadow, lit edge, then the face. */
  function ink(g, line, text, x, x0, width, h) {
    const face = paint(g, line.fill, x0, width, h);
    const stroke = (style) => { if (line.bold) { g.strokeStyle = style; g.lineWidth = line.bold; g.lineJoin = 'round'; g.strokeText(text, x, 0); } };
    if (line.glow) {
      g.save(); g.shadowColor = line.glow[0]; g.fillStyle = face;
      const strength = g.globalAlpha;
      for (const [blur, a] of [[line.glow[1] * 2.2, 0.55], [line.glow[1] * 0.8, 0.5]]) { g.globalAlpha = strength * a; g.shadowBlur = blur * g.getTransform().a; g.fillText(text, x, 0); }
      g.restore();
    }
    if (line.shade) { g.save(); g.shadowColor = line.shade; g.shadowBlur = 7 * g.getTransform().a; g.shadowOffsetY = 2 * g.getTransform().a; g.fillStyle = face; g.fillText(text, x, 0); g.restore(); }
    if (line.rim) { g.fillStyle = 'rgba(255,255,255,.75)'; g.fillText(text, x - 1.3, -0.7); }
    stroke(face);
    g.fillStyle = face;
    g.fillText(text, x, 0);
  }

  // How a letter arrives. Each returns where it is on the way: p runs 0 to 1, i is the letter, n how many.
  const LETTER = {
    tumble: { each: 0.045, dur: 0.34, at: (p) => ({ x: 70 * (1 - out(p)), y: 38 * (1 - out(p)), r: 0.6 * (1 - out(p)), s: 0.15 + 0.85 * back(p), a: clamp(p * 2) }) },
    drop: { each: 0.09, dur: 0.34, at: (p) => ({ y: -52 * (1 - back(p)), a: clamp(p * 1.8) }) },
    rise: { each: 0.06, dur: 0.4, at: (p) => ({ y: 26 * (1 - out(p)), s: 0.5 + 0.5 * out(p), a: p, blur: 3 * (1 - p) }) },
    arc: { each: 0.035, dur: 0.4, at: (p, i, n) => ({ y: -34 * (1 - out(p)) * (0.4 + i / n), x: 12 * (1 - out(p)), r: -0.3 * (1 - out(p)), a: p }) },
    track: { each: 0.012, dur: 0.45, at: (p, i, n) => ({ x: (i - (n - 1) / 2) * 11 * (1 - out(p)), a: clamp(p * 1.6) }) },
    spread: { each: 0.02, dur: 0.55, at: (p, i, n) => ({ x: (i - (n - 1) / 2) * 34 * (1 - out(p)), a: clamp(p * 2.5) }) },
    type: { each: 0.055, dur: 0.001, at: (p) => ({ a: p >= 1 ? 1 : 0 }) },
    reveal: { each: 0.05, dur: 0.22, at: (p) => ({ a: p }) },
    bounce: { each: 0.04, dur: 0.5, at: (p) => ({ y: -60 * (1 - bounced(p)), a: clamp(p * 4) }) },
    wave: { each: 0.05, dur: 0.5, at: (p) => ({ y: 30 * (1 - out(p)) - 14 * Math.sin(p * Math.PI), a: clamp(p * 2) }) },
    flip: { each: 0.05, dur: 0.36, at: (p) => ({ sy: back(p), a: clamp(p * 3) }) },
    wordPop: { by: 'word', each: 0.2, dur: 0.26, at: (p) => ({ s: 0.4 + 0.6 * back(p), a: clamp(p * 3) }) },
    wordRise: { by: 'word', each: 0.2, dur: 0.3, at: (p) => ({ y: 30 * (1 - out(p)), a: p, blur: 4 * (1 - p) }) },
    // The word comes into focus from just large, or snaps in from a sideways stretch.
    wordFocus: { by: 'word', each: 0.2, dur: 0.28, at: (p) => ({ s: 1.12 - 0.12 * out(p), a: clamp(p * 1.6), blur: 10 * (1 - out(p)) }) },
    wordSmear: { by: 'word', each: 0.2, dur: 0.24, at: (p) => ({ sx: 1 + 0.7 * (1 - out(p)), a: clamp(p * 2), blur: 7 * (1 - out(p)) }) },
  };
  // How a whole line arrives.
  const WHOLE = {
    fade: { dur: 0.3, at: (p) => ({ a: p, blur: 9 * (1 - p), s: 0.96 + 0.04 * p }) },
    // Comes into focus from a little large: blur to sharp, on an expo curve.
    focus: { dur: 0.42, at: (p) => ({ a: clamp(p * 2.4), blur: 14 * (1 - expo(p)), s: 1.1 - 0.1 * expo(p) }) },
    vslide: { dur: 0.34, at: (p) => ({ y: -170 * (1 - back(p)), a: clamp(p * 2.5), smear: 60 * (1 - p) }) },
    streak: { dur: 0.34, at: (p) => ({ x: -90 * (1 - out(p)), a: p, drag: 70 * (1 - p) }) },
    fromLeft: { dur: 0.3, at: (p) => ({ x: -420 * (1 - out(p)), a: clamp(p * 3) }) },
    fromRight: { dur: 0.3, at: (p) => ({ x: 420 * (1 - out(p)), a: clamp(p * 3) }) },
    slideRight: { dur: 0.4, at: (p) => ({ x: -34 * (1 - out(p)), a: p }) },
    zoom: { dur: 0.42, at: (p) => ({ s: 1 + 0.9 * (1 - out(p)), r: -0.24 * (1 - out(p)), a: clamp(p * 2), blur: 6 * (1 - p) }) },
    pop: { dur: 0.32, at: (p) => ({ s: 0.35 + 0.65 * back(p), a: clamp(p * 3) }) },
    wipe: { dur: 0.45, at: (p) => ({ wipe: out(p) }) },
    maskUp: { dur: 0.4, at: (p) => ({ mask: 1 - out(p) }) },
    none: { dur: 0.001, at: () => ({}) },
    // A rubber stamp: falls from large and lands hard.
    stamp: { dur: 0.22, at: (p) => ({ a: clamp(p * 3), s: 1 + 0.7 * (1 - out(p)), blur: 6 * (1 - out(p)) }) },
    swing: { dur: 0.55, at: (p) => ({ x: 150 * (1 - out(p)), y: 46 * (1 - out(p)), r: 0.35 * (1 - back(p)), s: 0.2 + 0.8 * out(p), a: clamp(p * 4) }) },
  };

  /** A number said climbs to its value over 0.9 s, with the grouping it was written with (10,000 or 1,00,00,000). */
  function counted(text, t) {
    const m = /^(\D*)(\d[\d,]*)(.*)$/.exec(text);
    if (!m) return text;
    const target = Number(m[2].replace(/,/g, '')), p = clamp(t / 0.9), now = Math.round(target * (p >= 1 ? 1 : 1 - 2 ** (-10 * p)));
    const grouped = !m[2].includes(',') ? String(now) : now.toLocaleString(/\d,\d\d,/.test(m[2]) ? 'en-IN' : 'en-US');
    return m[1] + grouped + m[3];
  }

  function drawLine(g, line, text, t, said) {
    if (line.count) text = counted(text, t);
    const { size, sx, width, h } = fit(g, line, text);
    const left = -width / 2;
    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    const words = line.spread ? text.split(' ') : null;
    // Words set apart across the measured width, as a line of captions under a headline.
    const each = words?.map((w) => g.measureText(w).width * sx), taken = each?.reduce((a, b) => a + b, 0);
    if (words && words.length > 1 && taken < (line.w || width)) {
      const span = line.w || width;
      const gap = (span - taken) / (words.length - 1);
      let x = -span / 2;
      words.forEach((word, i) => {
        const p = clamp((t - i * 0.18) / 0.22);
        g.save(); g.globalAlpha *= p; g.translate(x, (1 - out(p)) * 10); g.scale(sx, 1); ink(g, line, word, 0, 0, each[i] / sx, h); g.restore();
        x += each[i] + gap;
      });
      return;
    }
    const letters = LETTER[line.in];
    // Letters arrive one at a time, or whole words do.
    const chars = letters?.by === 'word' ? text.split(/(?<= )/) : [...text];
    // With the voice heard, each word arrives as it is said.
    const startOf = (i) => (said && letters?.by === 'word' && said[i] !== undefined ? said[i] : i * (letters?.each || 0));
    if (letters && t < startOf(chars.length - 1) + letters.dur) {
      chars.forEach((c, i) => {
        const p = clamp((t - startOf(i)) / letters.dur);
        if (!p) return;
        const m = letters.at(p, i, chars.length);
        const at = g.measureText(chars.slice(0, i).join('')).width * sx, own = g.measureText(c).width * sx;
        g.save();
        g.globalAlpha *= m.a ?? 1;
        if (m.blur) g.filter = `blur(${m.blur}px)`;
        g.translate(left + at + own / 2 + (m.x || 0), (m.y || 0) - h * 0.4);
        g.rotate(m.r || 0);
        g.scale((m.s ?? 1) * (m.sx ?? 1) * sx, (m.s ?? 1) * (m.sy ?? 1));
        g.translate(-own / 2 / sx, h * 0.4);
        ink(g, line, c, 0, -at / sx, width / sx, h);
        g.restore();
      });
      return;
    }
    g.save();
    g.translate(left, 0);
    g.scale(sx, 1);
    if (line.karaoke) {
      // Karaoke: the letters are light until said, then fill with the line's colour, letter by letter.
      const words = text.split(/(?<= )/), times = said ?? words.map((_, i) => i * 0.3);
      let upto = 0;
      words.forEach((word, i) => {
        const span = Math.max(0.12, Math.min(0.5, (times[i + 1] ?? times[i] + 0.4) - times[i]));
        const p = clamp((t - times[i]) / span);
        if (p > 0) upto = g.measureText(words.slice(0, i).join('')).width + g.measureText(word).width * (p < 1 ? Math.round(word.length * p) / word.length : 1);
      });
      ink(g, { ...line, fill: line.karaoke, glow: null }, text, 0, 0, width / sx, h);
      if (upto > 0) { g.beginPath(); g.rect(-20, -h * 2, upto + (upto >= g.measureText(text).width - 1 ? 40 : 0), h * 3); g.clip(); ink(g, line, text, 0, 0, width / sx, h); }
    } else ink(g, line, text, 0, 0, width / sx, h);
    g.restore();
    if (line.shine) shine(g, line, text, t, left, width, sx, h, size);
  }

  /** A band of light crossing the letters. */
  function shine(g, line, text, t, left, width, sx, h, size) {
    const p = ((t - 0.35) % 1.5) / 0.7;
    if (p < 0 || p > 1) return;
    const x = left - 60 + p * (width + 120);
    const band = g.createLinearGradient((x - left) / sx - 26, -h, (x - left) / sx + 26, -h * 0.4);
    band.addColorStop(0, 'rgba(255,255,255,0)'); band.addColorStop(0.5, 'rgba(255,255,255,.85)'); band.addColorStop(1, 'rgba(255,255,255,0)');
    g.save(); g.translate(left, 0); g.scale(sx, 1); g.fillStyle = band; g.fillText(text, 0, 0); g.restore();
  }

  function drawBox(g, style, t, line, text) {
    const box = style.box;
    let [x, y, w, h] = box.at;
    // The box keeps its measured margin around whatever words are in it, on whichever line they sit.
    const first = style.lines[0], k = line.h / first.h, pad = ((w - first.w) / 2) * k;
    w = fit(g, line, text).width + pad * 2;
    x = line.x - w / 2;
    y = line.y + (y - first.y) * k;
    h *= k;
    if (box.kind === 'select') {
      const p = out(clamp((t - 0.35) / 0.4));
      if (!p) return;
      g.fillStyle = box.colour; g.fillRect(x, y, w * p, h);
      g.save(); g.shadowColor = box.handle; g.shadowBlur = 18; g.fillStyle = box.handle;
      g.fillRect(x + w * p - 2, y - 2, 3.5, h + 4); g.beginPath(); g.arc(x + w * p, y + h + 4, 9, 0, 7); g.fill(); g.restore();
    }
    if (box.kind === 'dashed') {
      const p = out(clamp((t - 0.1) / 0.55));
      g.save(); g.strokeStyle = box.colour; g.lineWidth = 4; g.setLineDash([8, 7]); g.strokeRect(x, y, w * p, h); g.restore();
      // The pointer that drags the box open, then leaves.
      const gone = clamp((t - 0.75) / 0.35);
      if (gone < 1 && t > 0.05) {
        g.save(); g.translate(x + w * p + gone * 90, y + h * 0.72 + gone * 90); g.fillStyle = '#fff';
        g.beginPath(); g.moveTo(0, 0); g.lineTo(44, 14); g.lineTo(12, 44); g.closePath(); g.fill(); g.restore();
      }
    }
    if (box.kind === 'strike') {
      const p = out(clamp((t - 0.1) / 0.6));
      g.fillStyle = box.colour; g.fillRect(x, y, w * p, h);
    }
  }

  // Paper: the same "torn" edge every time it is drawn, so the editor and the export match.
  const torn = (i) => (Math.sin(i * 91.7) * 43758.5453) % 1;

  /** A torn strip or sheet with a soft shadow under it. Ragged on the short sides, or along the foot. */
  function sheet(g, x, y, w, h, fill, seed, foot) {
    g.save();
    g.shadowColor = 'rgba(0,0,0,.32)'; g.shadowBlur = 9 * g.getTransform().a; g.shadowOffsetY = 4 * g.getTransform().a;
    g.fillStyle = fill; g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y);
    if (foot) {
      g.lineTo(x + w, y + h);
      const teeth = Math.ceil(w / 14);
      for (let i = 1; i <= teeth; i++) { g.lineTo(x + w - (i - 0.5) * (w / teeth), y + h + 7); g.lineTo(x + w - i * (w / teeth), y + h); }
    } else {
      for (let i = 1; i <= 5; i++) g.lineTo(x + w + torn(seed + i) * 5, y + (h * i) / 5);
      for (let i = 5; i >= 1; i--) g.lineTo(x + torn(seed + i + 9) * 5, y + (h * (i - 1)) / 5);
    }
    g.closePath(); g.fill(); g.restore();
  }

  /** A loop drawn round the word by hand, a little past where it began. */
  function ring(g, colour, width, h, p) {
    if (p <= 0) return;
    g.save(); g.strokeStyle = colour; g.lineWidth = 4.2; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath();
    const steps = 80, to = Math.round(steps * out(p));
    for (let i = 0; i <= to; i++) {
      const a = -2.4 + (i / steps) * Math.PI * 2.3, wobble = 1 + 0.05 * Math.sin(a * 2.3) + (i / steps) * 0.07;
      const x = Math.cos(a) * (width / 2 + h * 0.62) * wobble, y = -h * 0.48 + Math.sin(a) * h * 1.02 * wobble;
      if (i) g.lineTo(x, y); else g.moveTo(x, y);
    }
    g.stroke(); g.restore();
  }

  /** What a line stands on, drawn in the line's own place so it moves with it. */
  function backing(g, line, text, index) {
    if (!line.strip && !line.stamp) return;
    const { width, h } = fit(g, line, text);
    if (line.strip) {
      g.save(); g.rotate(line.strip.tilt || 0);
      sheet(g, -width / 2 - h * 0.45, -h * 1.34, width + h * 0.9, h * 1.72, line.strip.fill, index * 17 + text.length);
      g.restore();
    }
    if (line.stamp) {
      sheet(g, -width / 2 - h * 0.42, -h * 1.34, width + h * 0.84, h * 1.68, '#f3f3ef', index * 31 + text.length);
      g.save(); g.strokeStyle = line.stamp; g.lineWidth = h * 0.085;
      g.beginPath(); g.roundRect(-width / 2 - h * 0.26, -h * 1.2, width + h * 0.52, h * 1.4, h * 0.14); g.stroke(); g.restore();
    }
  }

  /** A receipt: the sheet feeds out as far as the last item said, each item ticked off with a pen dash. */
  function receipt(g, box, lines, rows, at) {
    const shown = lines.map((line, i) => ({ line, text: rows?.[i], since: at(i) })).filter((x) => x.text);
    if (!shown.length || shown[0].since <= 0) return;
    const wide = Math.max(...shown.map(({ line, text }, i) => fit(g, line, text).width + (i ? 34 : 0)));
    const left = 300 - wide / 2 - 34, top = shown[0].line.y - shown[0].line.h - 26;
    let foot = shown[0].line.y + 14;
    shown.forEach(({ line, since }, i) => { if (i) foot += (line.y + 14 - foot) * expo(clamp(since / 0.45)); });
    const fed = expo(clamp(shown[0].since / 0.45));
    sheet(g, left, top, wide + 68, (foot - top) * fed, box.paper, 3, true);
    g.save(); g.strokeStyle = box.pen; g.lineWidth = 4.2; g.lineCap = 'round';
    shown.forEach(({ line, since }, i) => {
      const p = out(clamp((since - 0.2) / 0.25));
      if (!i || !p) return;
      const x = left + 34, y = line.y - line.h * 0.42;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + 18 * p, y - 3 * p); g.stroke();
    });
    g.restore();
  }

  // Everyday styles: any number of words, wrapped to the frame, following the voice word by word.
  // size is a share of the caption size the person chose; mode says what the word being said does.
  // No highlight colour is chosen for anyone: until the person picks one, a word stands out by the others stepping back.
  const WHITE = '#ffffff';
  const flow = (id, name, set) => ({ id, name, flow: true, font: 'sans900', size: 1, ls: -0.02, fill: WHITE, mode: 'none', accent: WHITE, in: 'bump', ...set });
  const FLOW = [
    // The everyday look: sentence case with a soft shadow, or dark words on a white card.
    flow('modern', 'Modern', { font: 'sans700', size: 0.76, shade: 'rgba(0,0,0,.75)', in: 'none' }),
    flow('modern-card', 'White card', { font: 'sans700', size: 0.68, fill: '#111111', panel: 'rgba(255,255,255,.96)', accent: '#b4492a', in: 'none' }),
    // Quiet words that swap; only a word the editor marks turns into a large italic.
    flow('style-1', 'Midnight Talk', { font: 'sans600', size: 0.68, ls: -0.02, shade: 'rgba(0,0,0,.55)', mode: 'key', key: 'playfair', keyScale: 1.75, only: true, accent: WHITE, in: 'none' }),
    flow('style-2', 'Soft Focus', { font: 'sans600', size: 0.7, ls: -0.045, shade: 'rgba(0,0,0,.6)', mode: 'key', key: 'sans900', keyScale: 1.45, only: true, accent: WHITE, in: 'none' }),
    flow('style-3', 'Handwritten', { font: 'narrow', size: 0.62, ls: -0.02, shade: 'rgba(0,0,0,.75)', in: 'none' }),
    flow('highlight', 'Highlighted word', { shade: 'rgba(0,0,0,.75)', mode: 'colour' }),
    flow('box', 'Boxed', { font: 'sans600', size: 0.72, panel: 'rgba(0,0,0,.62)', in: 'none' }),
    flow('clean', 'Clean', { font: 'sans800', size: 0.86, shade: 'rgba(0,0,0,.7)' }),
    flow('word-box', 'Word box', { font: 'round800', size: 0.88, shade: 'rgba(0,0,0,.6)', mode: 'box', accent: '#6d3df5' }),
    flow('reveal', 'Word by word', { font: 'sans800', shade: 'rgba(0,0,0,.7)', mode: 'reveal', in: 'none' }),
    flow('soft', 'Soft', { font: 'sans400', size: 0.92, ls: -0.02, shade: 'rgba(0,0,0,.75)', mode: 'dim', in: 'none' }),
    flow('one-word', 'One word', { size: 1.45, shade: 'rgba(0,0,0,.7)', mode: 'single', in: 'none' }),
    flow('punch', 'Punch caps', { font: 'cond', size: 1.3, caps: true, shade: 'rgba(0,0,0,.7)', mode: 'colour', accent: '#39ff5a' }),
    flow('editorial', 'Serif accent', { font: 'sans600', size: 0.9, shade: 'rgba(0,0,0,.65)', mode: 'key', accent: WHITE, key: 'serif' }),
    flow('glow', 'Glowing word', { font: 'sans800', shade: 'rgba(0,0,0,.7)', mode: 'glow', accent: '#4fd8ff' }),
    flow('fill', 'Colour fill', { font: 'geo800', size: 0.86, shade: 'rgba(0,0,0,.7)', mode: 'sweep', accent: '#ff5fa2' }),
    flow('typewriter', 'Typewriter', { font: 'neo600', size: 0.9, shade: 'rgba(0,0,0,.75)', mode: 'type', in: 'none' }),
    flow('subtitle', 'Subtitles', { font: 'helvetica', size: 0.62, shade: 'rgba(0,0,0,.95)', in: 'none' }),
    // The short-form looks: Helvetica Neue Bold, two or three words, a soft shadow and no outline. The word being said lifts and takes a colour.
    flow('neue', 'Karaoke', { font: 'helveticaBold', size: 0.96, ls: -0.03, shade: 'rgba(0,0,0,.8)', mode: 'colour', accent: '#ffe81a', pop: 1.08, dim: 1 }),
    flow('neue-caps', 'Bold caps', { font: 'helveticaBold', size: 1, ls: -0.015, caps: true, shade: 'rgba(0,0,0,.8)', mode: 'colour', accent: '#35f08a', pop: 1.1, dim: 1 }),
    flow('neue-pill', 'Pill', { font: 'helveticaBold', size: 0.9, ls: -0.03, shade: 'rgba(0,0,0,.5)', mode: 'box', accent: '#ff4a1c', pop: 1.05 }),
    flow('neue-serif', 'Editorial', { font: 'helveticaMedium', size: 0.86, ls: -0.035, shade: 'rgba(0,0,0,.7)', mode: 'key', key: 'serif', keyScale: 1.42, accent: WHITE }),
    flow('neue-word', 'One word', { font: 'helveticaBold', size: 1.5, ls: -0.04, caps: true, shade: 'rgba(0,0,0,.75)', mode: 'single', in: 'none' }),
  ];

  /** When each word starts, from the voice if it was heard, otherwise shared out by length. */
  function timing(words, heard, duration) {
    if (heard?.length === words.length) return heard;
    const all = words.reduce((n, w) => n + w.length + 2, 0), room = Math.min(duration || words.length * 0.34, words.length * 0.5) * 0.85;
    let before = 0;
    return words.map((w) => { const at = (before / all) * room; before += w.length + 2; return at; });
  }

  function drawFlow(g, style, text, t, { heard, duration, unit, motion, dark, pick }) {
    const rows = String(style.caps ? text.toUpperCase() : text).split('|').map((r) => r.trim().split(/\s+/).filter(Boolean)).filter((r) => r.length);
    // *Marked words* are the ones the editor chose to light up. Once a video has chosen, nothing else lights up by itself.
    const marked = [];
    let open = false;
    for (const row of rows) row.forEach((word, i) => {
      const stars = word.split('*').length - 1;
      marked.push(open || stars > 0);
      if (stars % 2) open = !open;
      row[i] = word.replaceAll('*', '');
    });
    const picking = pick || marked.some(Boolean);
    const words = rows.flat();
    if (!words.length) return;
    const times = style.all ? words.map(() => 0) : timing(words, heard, duration);
    let now = 0;
    times.forEach((at, i) => { if (t >= at - 0.02) now = i; });
    const longest = words.reduce((a, b) => (b.length > a.length ? b : a));
    const own = (i) => (style.mode === 'key' && (picking ? marked[i] : !style.only && words[i] === longest) ? style.key : style.font);
    let size = unit * style.size;
    const wide = (word, i) => { g.font = font(own(i), size * (own(i) === 'serif' || own(i) === 'playfair' || (style.only && own(i) === style.key) ? style.keyScale || 1.18 : 1)); g.letterSpacing = `${(style.ls || 0) * size}px`; return g.measureText(word).width; };
    const MAX = 510;
    const widest = Math.max(...words.map(wide));
    if (widest > MAX) size *= MAX / widest;
    const space = size * 0.27;
    // The words are set in lines that fit the frame; "|" starts a new one.
    const lines = [];
    let i = 0;
    for (const row of style.mode === 'single' ? [[words[now]]] : rows) {
      let line = null;
      for (const word of row) {
        const n = style.mode === 'single' ? now : i++, w = wide(word, n);
        if (!line || line.w + space + w > MAX) lines.push((line = { w: -space, words: [] }));
        line.words.push({ word, n, w });
        line.w += space + w;
      }
    }
    const tall = size * (style.lead || 1.18), top = -((lines.length - 1) * tall) / 2;
    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    const enter = (name, p) => (name === 'bump' ? { s: 0.86 + 0.14 * out(p) } : (WHOLE[name] || LETTER[name]).at(p, 0, 1));
    const chosen = motion && motion !== 'none' ? motion : motion === 'none' ? null : style.in;
    const each = LETTER[chosen];
    if (chosen && chosen !== 'none' && !each) {
      const m = enter(chosen, clamp(t / (chosen === 'bump' ? 0.12 : WHOLE[chosen].dur)));
      g.translate(m.x || 0, m.y || 0); g.rotate(m.r || 0); g.scale(m.s ?? 1, m.s ?? 1); g.globalAlpha *= m.a ?? 1;
      if (m.blur > 0.2) g.filter = `blur(${m.blur * 2}px)`;
      if (m.wipe !== undefined) { g.beginPath(); g.rect(-300, top - size * 1.5, 600 * m.wipe, lines.length * tall + size * 2); g.clip(); }
      if (m.mask !== undefined) g.translate(0, size * m.mask);
    }
    if (style.panel) {
      const w = Math.max(...lines.map((l) => l.w)) + size * 0.7;
      g.fillStyle = style.panel;
      g.beginPath(); g.roundRect(-w / 2, top - size * 0.98, w, (lines.length - 1) * tall + size * 1.34, size * 0.18); g.fill();
    }
    let typed = 0;
    if (style.mode === 'type') times.forEach((at, n) => { typed += n < now ? words[n].length : n === now ? Math.ceil(words[n].length * clamp((t - at) / 0.18)) : 0; });
    let before = 0;
    lines.forEach((line, row) => {
      let x = -line.w / 2;
      for (const { word, n, w } of line.words) {
        const said = n < now, saying = n === now, since = t - times[n];
        const letters = before;
        before += word.length;
        const at = x;
        x += w + space;
        let shown = word, alpha = 1, scale = 1, dy = 0, turn = 0, stretch = 1, soft = 0;
        if (style.mode === 'reveal') { if (since < -0.02) continue; const p = clamp(since / 0.16); alpha = p; scale = 0.7 + 0.3 * back(p); }
        if (style.mode === 'single') { const p = clamp(since / 0.14); scale = 0.75 + 0.25 * back(p); }
        // The word being said lifts a little out of the line, quickly, and holds there until the next one.
        if (style.pop && saying && style.mode !== 'single') scale *= 1 + (style.pop - 1) * back(clamp(since / 0.12));
        if (style.mode === 'dim') alpha = said ? 1 : saying ? 0.92 : 0.42;
        if (style.mode === 'type') { shown = word.slice(0, Math.max(0, typed - letters)); if (!shown) continue; }
        // A letter animation chosen for these styles moves them one word at a time.
        // Word animations land on the word as it is said; letter ones sweep across the line.
        if (each) { const p = clamp((t - (each.by === 'word' ? times[n] : n * Math.min(0.08, each.each * 2))) / (each.dur + 0.05)); if (!p) continue; const m = each.at(p, n, words.length); alpha *= m.a ?? 1; scale *= m.s ?? 1; stretch *= m.sx ?? 1; soft = m.blur || 0; dy += (m.y || 0) * 0.5; turn += (m.r || 0) * 0.5; }
        // With a white highlight there is no colour to see, so the other words are dimmed instead.
        if (style.accent === WHITE && style.mode !== 'box' && (picking ? !marked[n] : style.mode === 'colour' && !saying)) alpha *= style.dim ?? 0.6;
        g.save();
        g.globalAlpha *= alpha;
        g.translate(at + w / 2, top + row * tall + dy - size * 0.36);
        g.rotate(turn);
        g.scale(scale * stretch, scale);
        if (soft > 0.2) g.filter = `blur(${soft * g.getTransform().a}px)`;
        g.translate(-w / 2, size * 0.36);
        wide(word, n);
        if (style.mode === 'box' && (picking ? marked[n] : saying)) { g.fillStyle = style.accent; g.beginPath(); g.roundRect(-size * 0.13, -size * 0.92, w + size * 0.26, size * 1.18, size * 0.22); g.fill(); }
        let face = dark ? '#111111' : style.fill;
        if (style.grad && !dark) { const k = g.createLinearGradient(0, -size * 0.8, 0, size * 0.12); k.addColorStop(0, style.fill); k.addColorStop(1, style.grad); face = k; }
        if (picking) { if (marked[n] && style.mode !== 'box') face = style.accent; }
        else if (style.mode === 'colour' && saying) face = style.accent;
        else if (style.mode === 'sweep' && (said || saying)) face = style.accent;
        else if (style.mode === 'key' && word === longest) face = style.accent;
        if (style.mode === 'glow' && (picking ? marked[n] : saying)) { face = style.accent; g.save(); g.shadowColor = style.accent; g.shadowBlur = size * 0.5 * g.getTransform().a; g.fillStyle = face; g.fillText(shown, 0, 0); g.restore(); }
        if (style.shade && !dark) { g.save(); g.shadowColor = style.shade; g.shadowBlur = size * 0.2 * g.getTransform().a; g.shadowOffsetY = size * 0.04 * g.getTransform().a; g.fillStyle = face; g.fillText(shown, 0, 0); g.restore(); }
        g.fillStyle = face;
        g.fillText(shown, 0, 0);
        g.restore();
      }
    });
  }

  /** Shares a caption's words over the lines of a stacked style, the biggest line getting the strongest words. "|" sets the breaks by hand. */
  function split(style, text) {
    const n = style.lines.length;
    const hero = style.lines.reduce((best, l, i) => (l.h > style.lines[best].h ? i : best), 0);
    const blank = Array(n).fill('');
    const cased = (parts) => parts.map((p, i) => { const sample = style.lines[i].sample; return /[A-Z]/.test(sample) && sample === sample.toUpperCase() ? p.toUpperCase() : p; });
    if (text.includes('|')) {
      const all = text.split('|').map((p) => p.trim());
      // One part for every line keeps an empty part empty: "a | | b" leaves the big line out.
      if (all.length === n && all.some(Boolean)) return cased(all);
      const parts = all.filter(Boolean);
      if (parts.length === 1) blank[hero] = parts[0];
      else parts.forEach((p, i) => { const at = Math.min(i, n - 1); blank[at] = `${blank[at]} ${p}`.trim(); });
      return cased(blank);
    }
    const words = text.trim().split(/\s+/).filter(Boolean);
    // A style built around a number takes the number the words open with.
    if (/^\d+$/.test(style.lines[hero].sample) && words.length > 1 && /\d/.test(words[0]) && words[0].length <= 3) {
      const rest = words.slice(1), at = Math.max(1, Math.ceil(rest.length / 2));
      return [words[0], rest.slice(0, at).join(' '), rest.slice(at).join(' ')];
    }
    const total = text.length, sampled = style.lines.reduce((a, l) => a + l.sample.length, 0);
    let best = null;
    // The big line should carry a word that means something.
    const strong = words.reduce((a, b) => (b.length > a.length ? b : a), '');
    const place = (line, from, groups) => {
      if (line === n) {
        if (from !== words.length || !groups[hero]) return;
        const score = groups.reduce((a, group, i) => a + (group.length - (total * style.lines[i].sample.length) / sampled) ** 2 + (group ? 0 : 40), 0) + (strong.length < 4 || groups[hero].split(' ').includes(strong) ? 0 : 260);
        if (!best || score < best.score) best = { score, groups: [...groups] };
        return;
      }
      for (let to = from; to <= words.length; to++) place(line + 1, to, [...groups, words.slice(from, to).join(' ')]);
    };
    if (words.length && words.length <= 12) place(0, 0, []);
    else blank[hero] = words.join(' ');
    return cased(best?.groups ?? blank);
  }

  /** Words cut into rows of much the same length. */
  function balance(text, rows) {
    const words = text.split(/\s+/), each = text.length / rows, out = [''];
    for (const word of words) {
      const last = out[out.length - 1];
      if (last && out.length < rows && last.length + word.length / 2 > each) out.push(word);
      else out[out.length - 1] = last ? `${last} ${word}` : word;
    }
    return out;
  }

  // Captions saved with a look that has since been removed are drawn in the one that replaced it.
  const RETIRED = { outline: 'modern' };
  const find = (id) => STYLES.find((s) => s.id === id) ?? FLOW.find((s) => s.id === (RETIRED[id] ?? id));

  // The free fonts these styles use, as [family, package, weight, style]. A copy goes into every captioned video.
  const FILES = [
    ['Anton', 'anton', 400], ['Montserrat', 'montserrat', 300], ['Montserrat', 'montserrat', 800], ['Montserrat', 'montserrat', 900, 'italic'],
    ['Poppins', 'poppins', 800], ['Poppins', 'poppins', 800, 'italic'], ['Outfit', 'outfit', 300], ['Outfit', 'outfit', 400], ['Outfit', 'outfit', 600], ['Outfit', 'outfit', 700],
    ['Instrument Serif', 'instrument-serif', 400, 'italic'], ['Playfair Display', 'playfair-display', 500, 'italic'], ['Caveat', 'caveat', 600], ['Caveat', 'caveat', 700], ['Caveat Brush', 'caveat-brush', 400], ['Gochi Hand', 'gochi-hand', 400],
    ['Damion', 'damion', 400], ['Permanent Marker', 'permanent-marker', 400], ['Knewave', 'knewave', 400], ['Shadows Into Light', 'shadows-into-light', 400], ['Mea Culpa', 'mea-culpa', 400], ['Boogaloo', 'boogaloo', 400], ['Onest', 'onest', 700],
    ['Inter Variable', 'inter', '100 900'],
    ['Instrument Serif', 'instrument-serif', 400], ['Roboto Condensed', 'roboto-condensed', 500], ['Roboto Condensed', 'roboto-condensed', 700],
  ].map(([family, pkg, weight, style = 'normal']) => ({ family, weight: String(weight), style, pkg, file: pkg === 'inter' ? 'inter-latin-wght-normal.woff2' : `${pkg}-latin-${weight}-${style}.woff2` }));

  /** Runs the captions of a video on its clock: each clip's words are drawn in its own style on one canvas. */
  function mount(id, duration) {
    const stage = document.getElementById('caps'), canvas = stage.querySelector('canvas'), g = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height, unit = Math.min(w, h) / 1080;
    let last = 0;
    const render = (time) => {
      last = time;
      g.clearRect(0, 0, w, h);
      const frame = stage.getBoundingClientRect();
      for (const clip of stage.querySelectorAll('.clip')) {
        const from = Number(clip.dataset.start), long = Number(clip.dataset.duration), text = clip.firstElementChild;
        if (!text || time < from || time >= from + long) continue;
        // Where the person dragged the words, and how big they made them, is where and how big they are drawn.
        const box = text.getBoundingClientRect(), seen = frame.width > 0 && box.width > 0;
        const at = seen ? [(box.left + box.width / 2 - frame.left) / frame.width, (box.top + box.height / 2 - frame.top) / frame.height]
          : [0.5, (parseFloat(text.style.top) + parseFloat(text.style.fontSize) * 0.6) / h];
        // Set on the caption, or in the Edit panel, which writes ordinary style onto the words.
        const gap = text.style.letterSpacing, em = gap.endsWith('em') ? parseFloat(gap) : parseFloat(gap) / parseFloat(text.style.fontSize);
        draw(g, clip.dataset.look, w, h, time - from, text.textContent, {
          colour: clip.dataset.colour || text.style.color || undefined, base: clip.dataset.base || undefined,
          spacing: (clip.dataset.spacing ? Number(clip.dataset.spacing) : em) || 0, font: FONTS[clip.dataset.font] ? clip.dataset.font : undefined,
          leading: Number(clip.dataset.leading) || undefined, gradient: clip.dataset.gradient || undefined,
          duration: long, at, size: parseFloat(text.style.fontSize) / (84 * unit), motion: clip.dataset.motion || undefined,
          heard: clip.dataset.words ? clip.dataset.words.split(' ').map(Number) : undefined, dark: clip.dataset.dark !== undefined, pick: clip.dataset.pick !== undefined,
        });
      }
    };
    const tl = gsap.timeline({ paused: true });
    tl.to({}, { duration, ease: 'none', onUpdate: () => render(tl.time()) }, 0);
    window.addEventListener('hf-seek', (event) => render(event.detail.time));
    // Words typed or dragged in the editor show at once, and again when a font arrives.
    new MutationObserver(() => render(last)).observe(stage, { subtree: true, childList: true, characterData: true, attributes: true });
    document.fonts.addEventListener('loadingdone', () => render(last));
    render(0);
    window.__timelines = window.__timelines || {};
    window.__timelines[id] = tl;
  }

  /** In a video, the fonts sit beside this file and are fetched before the first frame is taken. */
  function loadFonts(folder) {
    for (const f of FILES) {
      const face = new FontFace(f.family, `url(${folder}/${f.file})`, { weight: f.weight, style: f.style });
      document.fonts.add(face);
      face.load().catch(() => {});
    }
  }

  /** Draws one caption on a canvas of width w and height h, t seconds after it appears.
   *  texts holds one string per line of the style; `at` is where its middle sits (0 to 1) and how big it is. */
  function draw(g, id, w, h, t, given, { duration, at = [0.5, 0.5], size = 1, motion, heard, dark, colour, base: plain, spacing = 0, font: face, pick, leading = 1, gradient } = {}) {
    let style = find(id);
    if (!style) return;
    const base = Math.min(w, h * 1.4) / 600;
    if (style.flow) {
      // The chosen colour goes to whatever the style picks out; with nothing picked out, to the words.
      const marks = pick || String(given).includes('*') || ['colour', 'box', 'sweep', 'key', 'glow'].includes(style.mode);
      style = { ...style, ls: (style.ls || 0) + spacing, lead: (style.lead || 1.18) * leading, ...(gradient && { grad: gradient }), ...(plain && { fill: plain }), ...(colour && (marks ? { accent: colour } : { fill: colour })), ...(face && (style.mode === 'key' ? { key: face } : { font: face })) };
      g.save();
      g.translate(w * at[0], h * at[1]);
      g.scale(base, base);
      // 84 px on a frame 1080 wide, in stage units.
      drawFlow(g, style, given ?? style.name, t, { heard, duration, unit: ((84 * Math.min(w, h)) / 1080 / base) * size, motion, dark, pick });
      g.restore();
      return;
    }
    // Headline styles already choose what stands out, so a highlight mark is only taken off.
    if (typeof given === 'string') given = given.replaceAll('*', '');
    const texts = typeof given === 'string' ? split(style, given) : given;
    const broken = typeof given === 'string' && style.lines.length === 1 && given.includes('|') ? given.split('|').map((s) => s.trim()).filter(Boolean).slice(0, 3) : null;
    const scale = base * size;
    const leaving = duration ? clamp((t - (duration - 0.16)) / 0.16) : 0;
    g.save();
    g.translate(w * at[0], h * at[1]);
    g.scale(scale * (1 - leaving * 0.04), scale * (1 - leaving * 0.04));
    g.translate(-300, -168);
    g.globalAlpha = 1 - leaving;
    if (style.behind) {
      const [x, y, bw, bh] = style.behind.at;
      g.save(); g.globalAlpha *= 0.3 * clamp(t / 0.5); g.font = `300 ${bh}px Outfit`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.strokeStyle = style.behind.colour; g.lineWidth = 1.6; g.letterSpacing = '0px'; g.strokeText(style.behind.text, x + bw / 2, y + bh / 2, bw); g.restore();
    }
    // "Big number" sets its lines beside a number; without a short one they are stacked instead.
    const stacked = /^\d+$/.test(style.lines[0].sample) && (texts?.[0] ?? '').length > 3;
    let lines = style.lines, rows = texts;
    // A one-line style given a long phrase takes two or three lines rather than shrinking out of sight.
    const only = lines[0], most = Math.max(14, only.sample.length * 1.4);
    if (lines.length === 1 && texts?.[0] && (texts[0].length > most || broken)) {
      rows = broken ?? balance(texts[0], Math.min(3, Math.ceil(texts[0].length / most)));
      const h = only.h * (rows.length > 2 ? 0.62 : 0.76), middle = only.y - only.h / 2;
      lines = rows.map((_, i) => ({ ...only, h, w: 0, y: middle + h / 2 + (i - (rows.length - 1) / 2) * h * 1.5 * leading, d: (only.d || 0) + i * 0.12 }));
    }
    // How tight the lines sit: 1 is as the style was drawn, less is tighter, about the middle of the block.
    if (leading !== 1 && lines.length > 1) { const mid = lines.reduce((a, l) => a + l.y, 0) / lines.length; lines = lines.map((l) => ({ ...l, y: mid + (l.y - mid) * leading })); }
    // The colour and font chosen for a caption go to its biggest line; the plain colour to the others.
    const hero = style.lines.reduce((best, l, i) => (l.h > style.lines[best].h ? i : best), 0);
    lines = lines.map((l, i) => {
      const key = style.lines.length === 1 || i === hero;
      return { ...l, zoom: size, ls: (l.ls || 0) + spacing, ...(key && colour && { fill: colour, ...(l.glow && { glow: [colour, l.glow[1]] }) }), ...(key && gradient && { fill: { v: [colour || (typeof l.fill === 'string' ? l.fill : (l.fill.v || l.fill.h)[0]), gradient] } }), ...(key && face && { font: face, k: 1 }), ...(!key && plain && { fill: plain }) };
    });
    // A style that follows the voice starts each line when its first word is said.
    const voice = (() => {
      if (!style.voice || !heard || !rows) return null;
      const all = rows.map((r) => String(r || '').split(/\s+/).filter(Boolean));
      if (all.reduce((a, r) => a + r.length, 0) !== heard.length) return null;
      let n = 0;
      return all.map((r) => { const at = heard.slice(n, n + r.length); n += r.length; return at; });
    })();
    // Small lines can sit flush with an edge of the big one, set in by a share of its width.
    const heroWidth = rows?.[hero] ? fit(g, lines[hero], rows[hero]).width : 0;
    lines = lines.map((l, i) => {
      if (!l.anchor || !heroWidth || !rows?.[i]) return l;
      const own = fit(g, l, rows[i]).width;
      if (own > heroWidth * 0.95) return l; // a small line wider than the big one stays centred: flush would push it off to one side
      const edge = lines[hero].x + (l.anchor === 'end' ? heroWidth / 2 : -heroWidth / 2);
      return { ...l, x: edge + (l.anchor === 'end' ? -own / 2 : own / 2) + (l.ax || 0) * heroWidth };
    });
    if (style.box?.kind === 'receipt') {
      const widths = lines.map((l, i) => (rows?.[i] ? fit(g, l, rows[i]).width : 0));
      const wide = Math.max(...widths.map((v, i) => v + (i && v ? 34 : 0)));
      lines = lines.map((l, i) => (widths[i] ? { ...l, x: 300 - wide / 2 + (i ? 34 : 0) + widths[i] / 2 } : l));
    }
    if (style.box?.kind === 'selection') {
      // A design tool's selection: guides run off the frame from the box's edges, handles at corners and middles, the frame darkens below.
      const shown = lines.map((l, i) => ({ l, text: rows?.[i] })).filter((x) => x.text);
      if (shown.length) {
        const pad = 10, wide = shown.map(({ l, text }) => fit(g, l, text).width);
        const left = Math.min(...shown.map(({ l }, i) => l.x - wide[i] / 2)) - pad, right = Math.max(...shown.map(({ l }, i) => l.x + wide[i] / 2)) + pad;
        const top = Math.min(...shown.map(({ l }) => l.y - l.h * 1.15)) - pad, bottom = Math.max(...shown.map(({ l }) => l.y + l.h * 0.3)) + pad;
        const X0 = 300 - (w * at[0]) / scale, X1 = 300 + (w * (1 - at[0])) / scale, Y0 = 168 - (h * at[1]) / scale, Y1 = 168 + (h * (1 - at[1])) / scale;
        const p = expo(clamp(t / 0.45)), fade = clamp(t / 0.3);
        g.save();
        const dark = g.createLinearGradient(0, top - 40, 0, Y1);
        dark.addColorStop(0, 'rgba(0,0,0,0)'); dark.addColorStop(0.35, `rgba(0,0,0,${0.42 * fade})`); dark.addColorStop(1, `rgba(0,0,0,${0.6 * fade})`);
        g.fillStyle = dark; g.fillRect(X0, top - 40, X1 - X0, Y1 - top + 40);
        g.strokeStyle = style.box.colour; g.lineWidth = 0.7;
        g.beginPath();
        for (const y of [top, bottom]) { const mid = (left + right) / 2; g.moveTo(mid - (mid - X0) * p, y); g.lineTo(mid + (X1 - mid) * p, y); }
        for (const x of [left, right]) { const mid = (top + bottom) / 2; g.moveTo(x, mid - (mid - Y0) * p); g.lineTo(x, mid + (Y1 - mid) * p); }
        g.stroke();
        g.restore();
        const handles = [[left, top], [(left + right) / 2, top], [right, top], [left, bottom], [(left + right) / 2, bottom], [right, bottom]];
        g.save(); g.fillStyle = style.box.handle; g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 3 * g.getTransform().a;
        handles.forEach(([x, y], i) => { const q = expo(clamp((t - 0.12 - i * 0.03) / 0.3)); if (q > 0) { g.beginPath(); g.arc(x, y, 3.4 * q, 0, 7); g.fill(); } });
        g.restore();
      }
    }
    if (style.box?.kind === 'receipt') receipt(g, style.box, lines, rows, (i) => t - (voice?.[i]?.length ? voice[i][0] : lines[i].d || i * 0.5));
    if (style.box && !['strike', 'selection', 'receipt'].includes(style.box.kind)) lines.forEach((line, i) => drawBox(g, style, t - i * 0.12, line, rows?.[i] ?? line.sample));
    lines.forEach((own, i) => {
      const set = stacked ? { ...own, x: 300, y: [165, 228, 276][i], h: [74, 40, 34][i], w: 0, k: 1 } : own;
      // A chosen motion replaces the style's own; the lines then follow one another.
      const line = motion ? { ...set, in: motion, d: i * 0.14 } : set;
      const text = rows?.[i] ?? line.sample;
      const begins = voice?.[i]?.length ? voice[i][0] : line.d || 0;
      const said = voice?.[i]?.map((at) => at - begins);
      const since = t - begins;
      if (!text || since <= 0) return;
      const whole = WHOLE[line.in];
      const m = whole ? whole.at(clamp(since / whole.dur)) : {};
      g.save();
      g.translate(line.x + (m.x || 0), line.y + (m.y || 0) - line.h / 2);
      g.rotate((line.rot || 0) + (m.r || 0));
      g.scale(m.s ?? 1, m.s ?? 1);
      // The slant is taken about the middle of the letters, so the line stays centred.
      if (line.skew) g.transform(1, 0, -line.skew, 1, 0, 0);
      g.translate(0, line.h / 2);
      g.globalAlpha *= m.a ?? 1;
      if (m.blur > 0.2) g.filter = `blur(${m.blur * scale}px)`;
      const trail = m.smear > 1 ? [0, m.smear] : m.drag > 1 ? [m.drag, 0] : null;
      if (trail) for (let k = 5; k > 0; k--) { g.save(); g.globalAlpha *= 0.16; g.translate((-trail[0] * k) / 5, (-trail[1] * k) / 5); drawLine(g, line, text, since, said); g.restore(); }
      // A wipe opens the line from the left; a mask lets it rise out of its own baseline.
      if (m.wipe !== undefined || m.mask !== undefined) {
        const wide = Math.max(fit(g, line, text).width, line.spread ? line.w : 0) + 80;
        g.beginPath(); g.rect(-wide / 2, -line.h * 1.6, wide * (m.wipe ?? 1), line.h * (m.mask === undefined ? 3 : 2.05)); g.clip();
        if (m.mask !== undefined) g.translate(0, line.h * 1.6 * m.mask);
      }
      backing(g, line, text, i);
      drawLine(g, line, text, since, said);
      if (line.ring) { const { width, h } = fit(g, line, text); ring(g, line.ring, width, h, clamp((since - 0.3) / 0.55)); }
      g.restore();
    });
    if (style.box?.kind === 'strike') lines.forEach((line, i) => drawBox(g, style, t - i * 0.12, line, rows?.[i] ?? line.sample));
    g.restore();
  }

  const MOTIONS = [
    ['', "Style's own"], ['tumble', 'Letter tumble'], ['drop', 'Letter drop'], ['bounce', 'Bounce'], ['wave', 'Wave'], ['flip', 'Flip'], ['rise', 'Soft rise'], ['arc', 'Arc in'],
    ['track', 'Letters close up'], ['type', 'Typewriter'], ['wordPop', 'Word by word, pop'], ['wordRise', 'Word by word, rise'], ['wordFocus', 'Word by word, focus'], ['wordSmear', 'Word by word, smear'], ['pop', 'Pop'], ['zoom', 'Zoom slam'], ['vslide', 'Blur drop'],
    ['maskUp', 'Rise from baseline'], ['wipe', 'Wipe'], ['streak', 'Streak'], ['swing', 'Swing in'], ['fade', 'Blur fade'], ['focus', 'Focus in'], ['none', 'No animation'],
  ];

  const api = {
    draw,
    mount,
    loadFonts,
    files: FILES,
    split: (id, text) => split(find(id), text),
    motions: MOTIONS,
    /** Stacked headline styles, then the everyday ones. */
    styles: STYLES,
    everyday: FLOW,
    fonts: FONTS,
    has: (id) => !!find(id),
    /** How many lines a style takes, with the words it was drawn from. */
    slots: (id) => find(id)?.lines?.map((l) => l.sample) ?? [],
    /** Letter widths that make the sample words as wide as they were measured. */
    calibrate(g) {
      return STYLES.map((s) => s.lines.map((line) => {
        if (!line.w || line.spread) return 1;
        const { width, sx } = fit(g, { ...line, k: 1 }, line.sample);
        return +(line.w / (width / sx)).toFixed(3);
      }));
    },
  };
  globalThis.RVCAP = api;
})();
