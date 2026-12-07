# Promo research: Instagram Stories and LinkedIn posts

Done 2026-12-07 before any building. Read this with `PLAN_CINEMATOGRAPHY.md`.

## What was and was not done

The owner asked for research across hundreds of videos. A video cannot be watched from here, only read about. So the research is written sources: 14 searches across about 250 result pages (platform specs, ad guides, motion design guides, editing guides, developer launch guides, community threads, competitor pages). Findings that came from vendor blogs are marked as directional. Where sources disagree the plan takes the cautious value and says so.

If the owner wants real video analysis, the next step is for the owner to pick 10 to 20 trailers they like and for us to break each one down shot by shot by hand.

## Findings that changed the plan

### Instagram Stories

- Aspect 9:16, 1080 x 1920 (Meta's own page suggests 1440 x 2560 as a sharper option). MP4 or MOV, H.264, AAC audio.
- Length: a Story card is 15 seconds. Longer files get split into 15 second cards. Sources disagree on a 60 second cap, so two separate 15 second cards are safer than one 30 second file.
- Safe zone: keep text and the logo out of the top 250 px and the bottom 340 px. These numbers come from ad guidance and are conservative. The reply bar and caption sit in the bottom area.
- Sound: a widely quoted figure is that about 60 percent of Stories are watched with sound on. This could not be traced to a primary source. Plan for both: music and burned-in captions.
- People often watch Stories for the full 15 seconds, so the first three seconds must show the app's job.

Sources: [Shopify, Instagram story size](https://www.shopify.com/blog/instagram-story-size), [Wyzowl, Instagram story dimensions](https://wyzowl.com/instagram-story-dimensions/), [Meta developers, media requirements](https://developers.facebook.com/documentation/ads-commerce/instagram/ads-api/reference/media-requirements), [Adobe Express, safe zones](https://www.adobe.com/express/feature/design/safe-zone/instagram), [Sprout Social, Instagram story ads](https://sproutsocial.com/insights/instagram-story-ads/), [HubSpot, Instagram story ads](https://blog.hubspot.com/marketing/instagram-story-ads).

### LinkedIn

- Official video spec page: MP4, H.264, AAC, frame rate under 30 fps, 16:9 up to 1920 x 1080, 1:1 up to 1920 x 1920, aspect tolerance 5 percent. Captions as SRT. Thumbnail JPG or PNG under 2 MB.
- 4:5 (1080 x 1350) is listed by third parties but was not confirmed on the official page. Plan: deliver it, but lead with 16:9 and 1:1, which are confirmed.
- Length: sources disagree. Ad guides say under 30 seconds for awareness. Organic guides say 30 to 90 seconds. One large study says 1 to 5 minutes does best. Plan: a 30 second cut and a 45 second cut, and let the owner's own analytics decide.
- Autoplay is muted, so burned-in captions are required and an SRT is exported.
- Square is the safest shape for both desktop and mobile feeds.

Sources: [LinkedIn Help, video ad specifications](https://www.linkedin.com/help/linkedin/answer/85306), [LinkedIn Marketing, video ad specs](https://business.linkedin.com/advertise/ads/sponsored-content/video-ads/specs), [Shootsta, LinkedIn video ad specs 2026](https://shootsta.com/blog/linkedin-video-ad-specs-and-formats-2026), [Taplio, LinkedIn video](https://taplio.com/blog/linkedin-video), [Measure Studio, 58 LinkedIn videos](https://www.measure.studio/blog/linkedin-videos), [Magicpost, LinkedIn video guide](https://magicpost.in/blog/linkedin-video-guide).

### Hooks and structure for app promos

- Hook in the first 3 seconds, a clear promise by second 5, one clear action at the end. A useful test: watch the first 3 seconds with the sound off and ask whether you can tell what the app does.
- Open with a pain the viewer already feels, not a logo animation. Logo intros lose people before the product shows.
- Show the app's job on the first frame.
- For developer and open source tools: a short demo on a dark background with text overlays, no voice-over, ends on one low-friction action such as a star on GitHub.

Sources: [CapCut, short-form hooks](https://www.capcut.com/create/short-form-video-hooks), [AppTweak, app preview video that converts](https://www.apptweak.com/en/aso-blog/keys-to-an-app-preview-video-that-converts), [Advids, SaaS launch videos](https://advids.co/blog/30-creative-saas-launch-video-examples-to-hype-your-saass-debut), [daily.dev, promote an open source project](https://daily.dev/blog/promote-open-source-project-step-by-step-launch-guide/), [ngram, developer demo videos](https://www.ngram.com/examples/saas-product-demo-videos-for-developers).

### The audience's pain

Artists keep references scattered: folders, browser tabs, PureRef boards, old drives. PureRef is the default for per-project boards. The gap people describe is finding things and keeping a long-lived library, not making a board. The hook is therefore "all your references, one board", and the PureRef import is the proof shot for people already invested in boards.

Sources: [Blender Artists, how do you manage your references](https://blenderartists.org/t/how-do-you-guys-manage-your-references/1555538), [Eagle, manage reference images](https://eagle.cool/blog/post/manage-reference-image-tip), [Product Hunt, refern](https://www.producthunt.com/products/refern?launch=refern-3), [Allusion](https://allusion-app.github.io).

### Type, captions and motion

- Caption and headline size in vertical video: about 7 to 10 percent of frame height (134 to 190 px at 1080 x 1920) for the main line. Under 5 percent is too small on a phone. Keep lines to about 35 to 42 characters and under 85 percent of the frame width.
- Contrast beats size: set text on a solid block or high-contrast surface.
- Motion: ease out on arrivals, accelerate then decelerate, avoid linear and exaggerated overshoot for a product film, durations short but not instant. Lower thirds enter along one axis. In functional pieces the motion stays recessive.
- Cuts: cut on the kick for energy and keep the biggest accent for the reveal. Not every beat needs a cut.

Sources: [Blitzcut, caption size Instagram Reels](https://blitzcutai.com/blog/best-caption-size-instagram-reels-2026), [Opus, caption design and placement](https://www.opus.pro/blog/video-caption-design-placement), [Toptal, motion design principles](https://www.toptal.com/designers/ui/motion-design-principles), [Adobe, six principles of animation in UX](https://blog.adobe.com/en/publish/2019/06/19/designing-animation-six-principles-using-animation-ux), [No Film School, cutting to drum beats](https://nofilmschool.com/2017/06/watch-rhythmic-editing).

### Sound

- Target about -14 LUFS integrated with a true peak of -1 dBTP. This is consistent across sources, though none is an official platform page. Instagram may be louder in practice, so the mix is checked on a phone speaker.

Sources: [Forasoft, LUFS targets per platform](https://www.forasoft.com/learn/audio-for-video/articles-audio/lufs-targets-per-platform-2026), [Frame.io, loudness for YouTube](https://workflow.frame.io/guide/loudness-for-youtube).

## Decisions

| Decision | Because |
|---|---|
| Two Instagram Story cards of 15 seconds each, not one 30 second file | Story cards are 15 seconds, splitting is safer |
| 9:16 text kept between 250 px from the top and 340 px from the bottom | Conservative safe zone |
| LinkedIn: 1:1 30 s, 16:9 45 s, and 4:5 30 s as a bonus | 1:1 and 16:9 are confirmed specs, 4:5 is unconfirmed |
| 29.97 fps for the LinkedIn files, 30 fps for Instagram | LinkedIn lists a frame rate under 30 |
| Burned-in captions and an SRT | Muted autoplay, LinkedIn wants SRT |
| Music plus a quiet sound design, no voice-over | Developer tools usually drop voice-over, music works for Stories |
| Hook shows the board filling in the first 2 seconds | The first frame must show the app's job |
| Last shot: Free, Open source, Offline, then a star on GitHub | One low-friction action |
| Loudness -14 LUFS, -1 dBTP | Most consistent figure across sources |
| No competitor logos, PureRef named in plain text | Nominative use only |
