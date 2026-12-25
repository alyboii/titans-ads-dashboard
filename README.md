# Titans Media ads dashboard

A read-only web dashboard for Meta (Facebook) Business Managers, ad accounts and campaigns. Built for the Titans Media technical assessment.

![The dashboard with sample data: the result in one sentence, seven metrics, a chart that compares each day with the previous period, and what changed](docs/dashboard.png)

**The numbers in this project are invented.** No Meta access was available, so the dashboard runs on sample data in the format of Meta's API, and says "Sample data" at the top. With an access token it uses the real API through the same code. That was tested up to Meta rejecting an invalid token, not with real campaigns.

## Start it

You need Node.js 22.18 or newer.

```bash
npm install
npm run setup
npm run dev
```

Open http://localhost:3000. `npm run setup` creates two private files that Git ignores: `.env.local` with the settings, and `demo-access.local.md` with the email and password to sign in. For a hosted demo, the sign-in details are sent separately.

### What to try

Each sample business shows a different situation:

| Business | Situation |
| --- | --- |
| Velora Fitness | Normal data. One ad account is not shared with the user. |
| Kite Mobile | Meta's request limit is reached. Numbers from three hours ago stay visible, with the reason. |
| Harbor Coffee | One ad account has no campaigns. |
| Oakfield Dental | The user may not list the ad accounts of this business. |

**Weekly report**, at the top of the dashboard, opens one page about the last seven full days, for the business or the ad account in view. Print it or save it as a PDF to send to a client.

To see what happens when the whole connection fails, set `SAMPLE_PROBLEM` to `token`, `permission`, `rate_limit` or `unavailable` in `.env.local`.

## Settings

All of them are read on the server only. [.env.example](.env.example) lists them too.

| Name | Needed | Purpose |
| --- | --- | --- |
| `SESSION_SECRET` | yes | Encrypts the session cookie. At least 32 characters. |
| `AUTH_USERS` | yes | Who may sign in, as `email:salt:hash`, separated by commas. |
| `META_ACCESS_TOKEN` | no | Connects to Meta. Empty: sample data. |
| `META_APP_SECRET` | no | Signs each request, for Meta apps that require it. |
| `ANTHROPIC_API_KEY` | no | Adds a button that lets Claude summarize the current view. |
| `SAMPLE_PROBLEM` | no | Shows an error screen. Only works with sample data. |

**To connect a real Meta account,** create a token with the `ads_read` and `business_management` permissions and set it as `META_ACCESS_TOKEN`. A system user token suits a server best, because it does not depend on one person's login.

## How it works

![The browser asks the server. A session check, the routes and a 15-minute cache come before the read-only Meta client, the only part that talks to Meta and holds the access token. Without a token, sample data answers.](docs/data-flow.svg)

| Part | Where |
| --- | --- |
| Session check in front of every page and endpoint | [src/proxy.ts](src/proxy.ts), and again in [src/server/api.ts](src/server/api.ts) |
| Meta client: paging, retries, error types | [src/server/meta/](src/server/meta/) |
| Cache and refresh | [src/server/ads/](src/server/ads/) |
| Sample data that answers like Meta | [src/server/sample/](src/server/sample/) |
| Calculations: totals, CTR, CPC, CPA, changes | [src/lib/](src/lib/) |
| Weekly report | [src/app/weekly/page.tsx](src/app/weekly/page.tsx) and [src/lib/weekly.ts](src/lib/weekly.ts) |
| Summary by Claude and the check of its figures | [src/server/summary/](src/server/summary/) |
| Interface | [src/components/dashboard/](src/components/dashboard/) |

## Decisions

- **Read-only by design.** The Meta client can only send GET requests, so no code in this app can change a campaign or a budget.
- **Private by default.** The session check covers every address except the sign-in page, build files and the tab icon. A new route cannot be left open by accident.
- **Sample data replaces only the network call.** It takes the same path as real data, including paging and error codes. A live connection that fails never falls back to it, because invented numbers could pass for real ones.
- **Ratios come from sums.** Total CPA is total spend divided by total conversions. The average of campaign CPAs would give a tiny campaign as much weight as a big one.
- **Each conversion counts once.** Meta reports one purchase under several names. The app picks one name per campaign, based on its objective: purchases, leads or app installs.
- **28 days instead of 30.** Four full weeks compare the same weekdays with each other. Today is left out, because it is not over yet.
- **Data is kept for 15 minutes,** which is how often Meta updates it. If a refresh fails, the last numbers stay, together with their age and the reason.
- **Different currencies are never added up.** The dashboard asks for one ad account instead.
- **The result comes first.** One sentence says what a conversion costs and how that changed. The chart below shows the same metric until another one is chosen. Fixed rules write the sentence, not AI.
- **The weekly report cannot disagree with the dashboard.** It is cut out of the same data by the same calculations. It also names the ad accounts that are missing. The browser's print window saves the PDF, so no PDF library is needed.
- **Color means better or worse.** The space between the two periods is green where the day did better and amber where it did worse. Spend stays gray, because more of it is neither good nor bad. Red only marks the brand, the current period and the selection.
- **The chart may zoom in.** If all values lie close together, the axis does not start at zero, because the two periods would look the same. The labels on the axis show where it starts. Bars always start at zero.
- **Filters live in the address,** so a view can be reloaded, shared and undone with the Back button. A shared link also survives the sign-in page.
- **Claude writes words, not numbers.** The server calculates every figure. If the text contains a figure that is not in the data, it is not shown. A summary is only requested after a click.

## Limits

- Everyone who can sign in sees the same businesses: all that the access token can read. There are no roles.
- All ad accounts of a business load at the same time. A business with hundreds of accounts would need a queue.
- Data, failed sign-in counts and summary limits are kept in the memory of one server. After a restart they start again, and several servers each keep their own. A shared store such as Redis would be the next step.
- Signing out removes the cookie from the browser. A copy made before that stays valid until its 8 hours are over.
- Five failed sign-ins block one email from one network address for 15 minutes. The address comes from `x-forwarded-for`, so a host other than Vercel must set that header itself.
- Right after a page reload, pressing Back twice very quickly can leave the last filter in place. The browser test for this fails now and then.
- Campaigns with other objectives, such as traffic, show no conversions or CPA. Custom conversions are not counted.
- A period can have up to 90 days. Meta only has numbers for the last 37 months.
- The figure check does not notice a correct figure that is credited to the wrong campaign.
- The summary was tested against a stand-in server, not with a real API key.

## Checks

```bash
npm run lint
npm run typecheck
npm test
```

The browser tests need Google Chrome and a build:

```bash
npm run build
npm run test:e2e
```

They cover sign-in, protected endpoints, filters, the calendar, error screens, keyboard use of the chart and phone layout, always with sample data.

## Deploy to Vercel

1. Import the repository at [vercel.com/new](https://vercel.com/new). The defaults are right for Next.js.
2. Add `SESSION_SECRET` and `AUTH_USERS` as environment variables. Copy the values from your `.env.local`.
3. Deploy. Add `META_ACCESS_TOKEN` or `ANTHROPIC_API_KEY` later in the same place, then deploy again.

## Built with

[Next.js](https://github.com/vercel/next.js), [React](https://github.com/facebook/react), [Tailwind CSS](https://github.com/tailwindlabs/tailwindcss), [Recharts](https://github.com/recharts/recharts), [TanStack Query](https://github.com/TanStack/query) and [Table](https://github.com/TanStack/table), [nuqs](https://github.com/47ng/nuqs), [React DayPicker](https://github.com/gpbl/react-day-picker), [Radix UI](https://github.com/radix-ui/primitives), [NumberFlow](https://github.com/barvian/number-flow), [Matter.js](https://github.com/liabru/matter-js), [iron-session](https://github.com/vvo/iron-session), [Zod](https://github.com/colinhacks/zod), [Lucide](https://github.com/lucide-icons/lucide) and the [Anthropic SDK](https://github.com/anthropics/anthropic-sdk-typescript). The font is [Lato](src/fonts/OFL.txt) (Open Font License).

The design was reviewed with the published rules of [Impeccable](https://github.com/pbakaus/impeccable), [UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) and [Taste](https://github.com/Leonxlnx/taste-skill). The diagram follows [Diagram Design](https://github.com/cathrynlavery/diagram-design). None of their code is part of this app.
