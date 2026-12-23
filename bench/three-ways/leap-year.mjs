export function lantern(L) {
  return class LeapYear extends L.Scene {
    async construct() {
      const row = (y, label) => new L.Text(label, { fontSize: .6 }).moveTo([0, y])
      const year = new L.Text('1900', { fontSize: 1.1 }).moveTo([0, 2.2])
      const four = row(.7, 'Four divides it: yes')
      const hundred = row(-.3, '100 divides it: yes')
      const fourHundred = row(-1.3, '400 divides it: no')
      const verdict = row(-2.6, 'February 1900 has 28 days')
      await this.step('four', { caption: 'Four divides 1900. The shortcut most people remember says that makes it a leap year.' })
      this.state = { year: 1900, by4: true }
      this.add(year, four)
      await this.play(new L.Indicate(four))

      await this.step('century', { caption: 'The calendar asks two more questions of a century year. 100 divides 1900, and 400 does not.' })
      this.state = { year: 1900, by4: true, by100: true, by400: false }
      this.add(hundred, fourHundred)
      await this.play(new L.Indicate(fourHundred))

      await this.step('answer', { caption: 'A century year is a leap year only when 400 divides it. February 1900 had 28 days.' })
      this.state = { year: 1900, by4: true, by100: true, by400: false, leap: false }
      this.add(verdict)
      await this.play(new L.Indicate(verdict))
    }
  }
}

export function plain() {
  return `<!doctype html><style>
    body{font:16px system-ui;color:#183649;text-align:center}
    input{font:inherit;width:6em;padding:.3em;text-align:center}
    table{margin:1em auto;border-collapse:collapse}td{padding:.3em .9em;border-bottom:1px solid #c8d2dc;text-align:left}
    output{display:block;margin:1em;font-weight:600}
    </style>
    <strong>Does February have a 29th?</strong><br><br>
    <label>Year <input type="number" id="year" value="1900" min="1600" max="2400"></label>
    <table>
      <tr><td>Four divides it</td><td id="by4"></td></tr>
      <tr><td>100 divides it</td><td id="by100"></td></tr>
      <tr><td>400 divides it</td><td id="by400"></td></tr>
      <tr><td>JavaScript's calendar says</td><td id="date"></td></tr>
    </table>
    <output></output>
    <script>
    const input = document.querySelector('#year')
    const show = () => {
      const year = Number(input.value)
      const by4 = year % 4 === 0, by100 = year % 100 === 0, by400 = year % 400 === 0
      const leap = by4 && (!by100 || by400)
      const real = new Date(Date.UTC(year, 1, 29)).getUTCMonth() === 1
      for (const [id, flag] of [['by4', by4], ['by100', by100], ['by400', by400]]) document.querySelector('#' + id).textContent = flag ? 'yes' : 'no'
      document.querySelector('#date').textContent = real ? '29 February exists' : 'no 29 February'
      document.querySelector('output').value = 'February ' + year + ' has ' + (leap ? 29 : 28) + ' days.'
    }
    input.oninput = show
    show()
    </script>`
}

export const review = {
  claim: 'Is every year that four divides a leap year?',
  lantern: 'Three lines appear in a scripted order for one year. The verdict is typed, not computed.',
  plain: 'Type any year and the three answers and the browser’s own calendar update together. Nothing asks the reader to predict first.',
  rayner: 'The reader predicts before the century questions appear, and four chosen years each get the whole story, checked against Date.',
  lesson: 'Ask for the prediction before showing the rule that overturns it. A free input shows more cases but teaches the order less.',
}
