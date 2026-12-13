# Contributing to OpenVibeCut

Thanks for helping. Bug reports, fixes, new caption styles, effects and docs are all welcome.

## Quick start

Fork [manoswe/OpenVibeCut](https://github.com/manoswe/OpenVibeCut) on GitHub, then:

```bash
git clone https://github.com/<your-username>/OpenVibeCut.git
cd OpenVibeCut
npm install
npm start          # then open http://127.0.0.1:4500
```

Before you open a pull request, run:

```bash
npm run typecheck && npm test && npm run build
```

All three must pass.

## Ways to help

- **Report a bug.** Open an [issue](https://github.com/manoswe/OpenVibeCut/issues) with the steps to reproduce, what you expected, and what happened. A screenshot or short recording helps.
- **Suggest an idea.** Open an issue and describe the problem you want solved.
- **Fix something small.** Typos, docs and one-line fixes can go straight to a pull request.
- **Build something bigger.** Open an issue first and wait for a maintainer to say "go ahead". This saves you from writing something we can't merge.

## Making a pull request

1. Fork the repo and create a branch.
2. Make one change per pull request. Don't mix a fix with a refactor or a redesign.
3. Match the style of the code around you.
4. Add a test for what you changed. A bug fix needs a test that fails without the fix.
5. Run the app and try your change. For UI changes, add a screenshot or recording to the pull request.
6. Sign off your commits with `git commit -s`.
7. In the description, say what changed, why, and link the issue.

A maintainer reviews every pull request. We may ask for changes or a smaller scope. If a pull request is quiet for 14 days, we close it. You can reopen it any time.

## Please don't

- Add a dependency without asking in the issue first.
- Add tracking, analytics, accounts or API keys.
- Commit `dist/`, `node_modules/`, your `projects/` folder, or any keys.
- Add anyone else's footage, faces, names or brand, including in demos.
- Add fonts, music or sounds unless their licence allows redistribution. Say where each one came from in the pull request.
- Use `any`, `@ts-ignore` or leave commented-out code and debug logs behind.

## Using AI tools

That's fine, but you are the author. Read and run every line before you submit it, and be able to explain it. Coding agents in this repo must also follow [AGENTS.md](AGENTS.md).

## Security

Please report security problems privately to the maintainers through openvibecut.com, not in a public issue.

## Licence of your contribution

OpenVibeCut uses the [GNU AGPL-3.0](LICENSE). By sending a pull request you confirm that you wrote it or have the right to share it, that it is licensed under the AGPL-3.0 with the additional terms in [NOTICE.md](NOTICE.md), and that you also grant the maintainers the right to license your contribution under other terms, for example a commercial licence for companies that can't use the AGPL. You keep your copyright.

## Sponsors

Sponsors keep OpenVibeCut free. Pull requests that remove, hide, shrink, cover, reorder or redirect the sponsor spots are not merged. If your change moves a screen they sit on, move them with it. Sponsors are added on openvibecut.com, never in this repository.

## Name and logo

"OpenVibeCut" and its logo belong to the project, and the code licence does not cover them. A modified copy must use its own name and logo.

## Using OpenVibeCut for paid work

Allowed. Freelancers, agencies and companies can make videos for clients and keep everything they make. If you distribute a modified version, or host one as a service for others, the AGPL-3.0 requires you to publish your source under the same licence and keep the credit in [NOTICE.md](NOTICE.md). If you need other terms, ask through openvibecut.com.
