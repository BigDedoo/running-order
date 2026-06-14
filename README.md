# Festival Running Order

A small shared web app for planning which festival acts your friends want to attend.

## Run

```bash
npm start
```

Open `http://localhost:3000`.

## What It Does

- Displays the festival running order day by day.
- Lets each person join with their name.
- Lets users mark acts they want to attend.
- Shows which friends are attending each act.
- Stores shared state in `data/state.json`.

## Updating The Official Running Order

Edit `data/state.json` after the first run, or send a `POST /api/schedule` request with this shape:

```json
{
  "festival": {
    "name": "Festival Name",
    "location": "City, Country"
  },
  "schedule": [
    {
      "id": "friday",
      "label": "Friday",
      "date": "2026-07-03",
      "acts": [
        {
          "id": "friday-1800-artist-name",
          "time": "18:00",
          "stage": "Main Stage",
          "artist": "Artist Name",
          "genre": "Rock",
          "notes": "Optional note"
        }
      ]
    }
  ]
}
```

For real sharing with friends, run this app on one reachable machine or deploy it to a Node-capable host. Everyone who opens the same app URL will see the same likes.
