# Post video to TikTok, Reels and Shorts

A GitHub Action that schedules one MP4 to **TikTok, Instagram Reels and YouTube Shorts** in a single step, through [PostReplay](https://www.postreplay.com/?ref=gh-action).

Use it when videos live in a repository: a render pipeline, a release video, a content repo your team reviews in pull requests.

## Setup
1. Create a free PostReplay account and connect your TikTok, Instagram and YouTube accounts ([postreplay.com](https://www.postreplay.com/?ref=gh-action)). The free plan has 10 videos a month; one video on all three platforms counts as one.
2. Create an access token under **Agents → Access tokens**. Set its access to **Post without asking**, or to **Ask me before posting** if you want to approve each video in the app. The default, **Read only**, can't schedule.
3. In your repository: **Settings → Secrets and variables → Actions → New repository secret**, named `POSTREPLAY_TOKEN`.

## Example: post from the Actions tab
```yaml
name: Post video
on:
  workflow_dispatch:
    inputs:
      file: { description: "Path to the MP4", required: true }
      at: { description: "When, e.g. 2027-01-12T18:00 or now", required: true }
      caption: { description: "Caption", default: "" }
      title: { description: "YouTube title", required: true }

jobs:
  post:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with: { lfs: true }
      - uses: Fredibau/post-video-action@v1
        id: post
        with:
          token: ${{ secrets.POSTREPLAY_TOKEN }}
          file: ${{ inputs.file }}
          at: ${{ inputs.at }}
          timezone: Europe/Vienna
          caption: ${{ inputs.caption }}
          tiktok: "@yourbrand"
          instagram: "@yourbrand"
          youtube: "@yourbrand"
          youtube-title: ${{ inputs.title }}
      - run: echo "Scheduled ${{ steps.post.outputs.post-id }}"
```

Run it with `dry-run: true` first. It uploads and validates (accounts, caption, time) without scheduling anything.

## Inputs
| Input | Required | What it does |
|---|---|---|
| `token` | yes | PostReplay access token (keep it in a secret) |
| `file` | one of these | Path to the MP4, up to 100 MB |
| `media-id` | one of these | Reuse an earlier upload (`med_…`, kept 48 h) |
| `at` | yes | ISO time like `2027-01-12T18:00`, or `now` |
| `timezone` | no | IANA zone for `at`, e.g. `Europe/Vienna` |
| `caption` | no | Caption for TikTok and Instagram |
| `tiktok`, `instagram`, `youtube` | at least one | Account handles. Leave one empty to skip that platform |
| `youtube-title` | with `youtube` | YouTube title |
| `brand` | no | `brand_…`, only for workspaces with several brands |
| `ai-generated` | no | `true` labels the video as AI-generated on each platform |
| `dry-run` | no | `true` validates only |

**Outputs:** `post-id`, `status`, `media-id`.

## Safety
- Inputs are passed to the script as environment variables, never spliced into a shell command, so a caption can't run code.
- A wrong handle is refused before anything is posted. The error names the account the brand actually has.
- Each workflow run sends an idempotency key, so re-running a run returns the same post instead of posting twice.
- With **Ask me before posting** access, a scheduled post waits for your OK in PostReplay.

More examples (Node, Python, prompts for Claude and ChatGPT): [postreplay-examples](https://github.com/Fredibau/postreplay-examples). API docs: [postreplay.com/agents](https://www.postreplay.com/agents).

MIT licensed.
