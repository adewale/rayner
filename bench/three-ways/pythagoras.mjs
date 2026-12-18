function frame(a, slide) {
  const b=4, side=a+b
  const top = b*Math.max(slide-1,0), left=a*Math.max(slide-1,0)
  const x=side-b*Math.min(slide,1), y=side-a*Math.min(slide,1)
  return [
    [[0,0],[a,0],[0,b]],
    [[side,top],[side,top+a],[a,top]],
    [[x,y],[x-a,y],[x,y-b]],
    [[left,side],[left,b],[left+b,side]]
  ]
}

export function lantern(L) {
  return class extends L.Scene {
    async construct() {
      const board = (offset,slide) => {
        const pieces = frame(3,slide).map(points=>new L.Polygon(points.map(([x,y])=>[offset+.74*(x-3.5),.74*(y-3.5)]),
          {fill:L.BLUE,stroke:'#18344a'}))
        return new L.Group(new L.Square({side:7*.74,fill:'#263647',stroke:L.GOLD}).moveTo([offset,0]),...pieces)
      }
      await this.step('gap',{caption:'Each gap edge is a hypotenuse. The two acute angles beside a corner sum to 90°, leaving a square corner.'})
      this.state={legs:[3,4],frame:49,covered:24,slide:0}
      const copy = board(3.3,0)
      this.add(new L.Text('Two frames of 49     /     Four triangles cover 24 in each').moveTo([0,3.3]))
      await this.play(new L.FadeIn(board(-3.3,0)), new L.FadeIn(copy))
      await this.step('split',{caption:'Slide one piece, then the remaining pair. The four triangles still cover 24. The gap splits into squares of area 9 and 16.'})
      for (const slide of [1,2]) {
        this.state.slide=slide
        await this.play(new L.Transform(copy,board(3.3,slide),{runTime:1.45}))
      }
      this.add(new L.Text('c²').moveTo([-3.3,0]),new L.Text('9').moveTo([1.82,1.48]),new L.Text('16').moveTo([4.41,-1.11]),
        new L.Text('49 minus 24 = 9 + 16').moveTo([0,-3.3]))
    }
  }
}

export function plain() {
  return `<style>body{font:16px system-ui;color:#20374a}svg{width:100%;max-height:215px;display:block}label{display:inline-block}output{display:block;margin:10px 0}</style>
  <label>Leg a <input type=range min=2 max=4 value=3></label>
  <label>Slide <input type=range min=0 max=2 step=.01 value=2></label>
  <svg viewBox="0 0 340 170"></svg><output></output>
  Blue triangles slide without overlap. Each sloping edge on the left has length c. The two acute angles beside it leave a square corner. Slide fully right to split the same gap into two squares.
  <script>
  ${frame}
  const [leg,slide]=document.querySelectorAll('input')
  function draw(){
    const a=+leg.value, side=a+4
    const board=(shift,t)=>'<g transform="translate('+shift+' 165) scale('+(160/side)+' '+(-160/side)+')"><rect width="'+side+'" height="'+side+'" fill="#ffe099"/>'+frame(a,t).map(tri=>'<polygon points="'+tri.join(' ')+'" fill="#1583ae" stroke="white" stroke-width=".04"/>').join('')+'</g>'
    document.querySelector('svg').innerHTML=board(5,0)+board(175,+slide.value)
    document.querySelector('output').textContent='Legs '+a+' and 4 · Gap = '+side*side+' − '+(8*a)+' = '+(a*a+16)+(+slide.value===2?' = '+a*a+' + 16':'')
  }
  leg.oninput=slide.oninput=draw
  draw()
  </script>`
}

export const review = {
  claim: 'Four rigid right triangles leave the same uncovered area after rearrangement.',
  lantern: 'The reference stays put during both slides. The first corner argument still needs the caption.',
  plain: 'Scrubbing the slide tests even the crooked gap, and changing a tests equal legs.',
  rayner: 'Subtracting the four triangles up front gives a prediction to check against both labelled squares.',
  lesson: 'Check rigidity and non-overlap during motion and justify the right angles at the endpoints.'
}
