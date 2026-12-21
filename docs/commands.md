# Commands

Run as `node src/cli.ts <command>`. `<video>` is a project folder.

## Everyday

| Command | Does |
| --- | --- |
| `home [folder]` | Starts the app |
| `install` | Adds `openvibecut` to your agents |
| `connect` / `stop` | Starts or stops the agent waiting for jobs |
| `open` / `status` / `doctor` | Opens the app, shows its state, checks the setup |
| `new <video> --ratio 9:16` | Creates a project |

## Used mostly by the agent

| Command | Does |
| --- | --- |
| `clip <dir> scan URL`, `listen`, `fetch --spans` | Long video link to 9:16 clip projects: reads captions and replay curve, fetches only the picked seconds |
| `cut <video>` | Joins talking clips; removes pauses, fillers and retakes |
| `captions <video>` | Captions the speech (`--style`, `--set`, `--mark`) |
| `captions-styles <video>` | Lists every caption style and when to use it |
| `camera <video>` | Lists shots or sets a camera move |
| `effects <video>` | Lists, adds, changes or removes effects |
| `sfx <video>` | Lists or places sounds |
| `outline <video>` | The timeline in a few lines |
| `stills <video>` | One sheet of pictures of the edit, without rendering |
| `review <video>` | Checks pacing, reading time, safe areas and sound |
| `context <video>` | Prints your profile and copies brand files in |

Run `node src/cli.ts` with no command for the full list.

Retake removal is rule based and written for English.
