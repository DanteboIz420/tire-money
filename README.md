# TIRE MONEY

Go sideways until the tires are gone, then buy more. A comic-book drift game with ridiculous smoke.

**[Play it in your browser](https://tire-money.vercel.app)** (computer or phone, controller works too)

![A drift around the roundabout](docs/drift.gif)

Claude Opus 5.6 made this game for a YouTube video. It is open source now, so fix it, break it, or add your own car.

## Run it on your computer

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
git clone https://github.com/DanteboIz420/tire-money.git
cd tire-money
npm install
npm run dev
```

Open http://localhost:5188. Change something in `src/`, refresh the page, and you see it.

`npm run build` puts the whole game in a single file, `TIRE MONEY.html`. Double-click it and it runs, no internet needed.

## Controls

| | Keyboard | Mouse | Xbox controller | Phone |
|---|---|---|---|---|
| Drive | W A S D or arrows | hold left button | RT, LT and left stick | left thumb |
| Handbrake | Space | hold right button | A or RB | right thumb |
| Camera | Q and E | wheel, drag middle button | right stick | |
| Swap car | V | V | Y | pause menu |
| Paint | C | C | X | pause menu |
| Time of day | T | T | LB | |
| Reset | R | R | View | |

## Where things are

| Folder | What is in it |
|---|---|
| `src/game` | driving physics, input, score |
| `src/car` | the three cars, built in code |
| `src/world` | the island, roads and props |
| `src/gfx` | the comic look, smoke and skid marks |
| `src/ui` | menus and the text messages |
| `src/audio.js` | engine, tires and music, all generated |

There are no 3D model files. Everything is made in code with [three.js](https://threejs.org).

## Help out

Bugs, ideas and pull requests are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE). Use it, change it, share it, just keep the license text. The libraries it uses are listed in [THIRD_PARTY.md](THIRD_PARTY.md).
