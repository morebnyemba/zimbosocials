<?php

/*
 * Course content: AI Video Making for adverts and social media.
 * Loaded by the 2026_12_13_000002 data migration. Lesson bodies use the
 * markdown subset LessonBody.tsx renders (##, ###, -, 1., >, **bold**).
 */

return [
    'slug' => 'ai-video-making',
    'title' => 'AI Video Making for Adverts and Social Media',
    'summary' => 'Make professional video adverts with AI: scripts, consistent characters, image-to-video, natural voiceovers and editing for Facebook, Instagram and TikTok, without a film crew or wasted credits.',
    'description' => "AI tools can now turn a script and a few images into a video advert that would have needed a camera crew a few years ago. They can also burn through money fast if you don't have a process.\n\nThis course gives you a proven workflow: plan the advert, write a script that sells, generate consistent images, animate them, add a natural voiceover, and edit it into the right formats for each platform. You'll also learn what these tools cost, how to avoid paying twice for the same shot, and how to stay honest and legal with AI content.\n\nTool names change quickly, so the course teaches the method first. Examples mention popular tools at the time of writing.",
    'price' => 25,
    'sort_order' => 20,
    'lessons' => [
        [
            'module_title' => 'Module 1: Getting started',
            'title' => 'What AI video can (and can\'t) do for your business',
            'duration_minutes' => 9,
            'is_preview' => true,
            'body' => <<<'MD'
AI video tools turn text and images into moving footage, generate natural voices and even create background music. For a small business, that means a polished advert for the cost of some credits and a few hours.

## What it does well
- **Product and lifestyle scenes:** a family enjoying a meal, a shop at sunrise, a phone on a desk.
- **Mood and atmosphere:** city streets, landscapes, close-ups, slow camera moves.
- **Voiceovers:** natural narration in many accents and languages.
- **Speed:** test three different advert ideas in the time one traditional shoot would take.

## Where it still struggles
- **Exact products:** AI will invent its own version of your product. If the advert must show your real product, film it or use a real photo as the starting image.
- **Text in the video:** AI often misspells words on signs and screens. Add text yourself in editing.
- **Hands, faces in motion and lip-sync:** better every month, but still the most likely things to look wrong, and lip-sync costs extra.
- **Long continuous scenes:** most tools generate 5 to 10 seconds at a time. Longer adverts are built from several clips.

## The right mindset
Think like a director, not a button-presser. The AI is your camera crew and actors; you still decide the story, the shots and the message. Businesses that plan get great results for little money. Businesses that type "make me an advert" get random clips and empty wallets.

> Use AI for the scenes around your product, and real footage or photos for the product itself. That mix looks professional and stays honest.

## Your task
Write down one advert you'd like to make: what you're selling, who it's for, and where it will run.
MD,
        ],
        [
            'module_title' => 'Module 1: Getting started',
            'title' => 'The toolkit and what it really costs',
            'duration_minutes' => 11,
            'body' => <<<'MD'
You'll use four kinds of tools. Many platforms bundle several together, so you may need only one or two accounts.

## The four tools
1. **Image generator:** creates the keyframes (still images) for each shot. Examples: Google's Imagen and Gemini, Midjourney, Flux, the image models inside ElevenLabs or Canva.
2. **Video generator:** turns an image or a description into a short moving clip. Examples: Google Veo, Kling, Runway, Sora, Hailuo.
3. **Voice generator:** reads your script in a natural voice. Examples: ElevenLabs, plus the voices built into some editors.
4. **Editor:** puts the clips, voice, music and text together. Examples: CapCut (free, phone or computer), DaVinci Resolve (free, computer), Canva.

## How pricing works
Most AI tools sell **credits**. Each generation uses credits based on:
- **The model:** top models can cost several times more than "fast" or "lite" versions.
- **Length:** video is usually priced per second. A 10-second clip costs about twice a 5-second one.
- **Extras:** generating sound with the video, higher resolution and lip-sync all cost more. Lip-sync is often one of the most expensive steps.
- **Variations:** asking for 4 versions costs 4 times as much.

## Where money gets wasted
- Generating video before the script and shots are planned
- Re-running the same generation hoping it comes out better, without changing the prompt
- Using the most expensive model for test shots
- Generating 10-second clips when the edit only needs 3 seconds
- Paying for lip-synced dialogue when narration would do the job

> Always check the price before you press generate. Test ideas with cheap images and fast models, and use the premium video model only for final shots.

## A rough budget rule
Plan the advert so the expensive part (video generation) happens once per shot. Images are cheap, so do your experimenting there.

## Your task
Sign up for one image tool, one voice tool and a free editor. Find each tool's price list and note what a 5-second clip costs.
MD,
        ],
        [
            'module_title' => 'Module 2: Plan before you generate',
            'title' => 'Writing a script that sells in 15 to 45 seconds',
            'duration_minutes' => 12,
            'body' => <<<'MD'
Every great AI advert starts with a script, not a prompt. The script decides the shots, the voiceover and the length, which means it also decides your cost.

## Use narration, not dialogue
For adverts, a **single narrator** (voiceover) or **one person speaking to camera** works best:
- Narration is cheaper: no lip-sync needed.
- It's easier to edit: you can cut and swap visuals freely under one voice.
- It sounds more professional than two AI characters talking to each other, which often feels stiff.

## The advert structure
1. **Hook (0 to 3 seconds):** a problem, a surprising line or a striking image. "Your business is great. So why does nobody know?"
2. **Problem (3 to 10 s):** show the frustration your customer feels.
3. **Solution (10 to 25 s):** introduce your product or service and what changes.
4. **Proof (optional):** a result, a number, a happy customer.
5. **Call to action (last 5 s):** what to do now, shown on screen and said aloud. "WhatsApp us today."

## Length guide
Narration runs at roughly 2 to 2.5 words per second.
- **15 seconds:** about 30 to 35 words. Great for TikTok and Reels.
- **30 seconds:** about 65 to 75 words.
- **45 seconds:** about 95 to 110 words. Good for a full story.

Read your script aloud with a timer before generating anything.

## Writing tips
- One idea per sentence.
- Use words your customers use, and local names and places if they fit.
- Leave pauses: silence over a strong image is powerful.
- Say the brand name at least twice, and show it at the end.

> Write the script so each sentence matches one shot. This makes the shot list almost write itself.

## Your task
Write a 30-second narration script for your advert using the five-part structure. Time it out loud.
MD,
        ],
        [
            'module_title' => 'Module 2: Plan before you generate',
            'title' => 'Shot lists and storyboards',
            'duration_minutes' => 10,
            'body' => <<<'MD'
A shot list turns your script into a list of exactly what to generate. It's the single best way to save money, because you only generate what you'll use.

## Build the shot list
For each line of the script, write:
- **Shot number and length:** e.g. "Shot 3, 4 seconds".
- **What we see:** "A woman in a small tailoring shop looks at her empty order book."
- **Camera:** close-up, wide shot, slow push-in, side view.
- **Mood and light:** warm morning light, busy, calm, hopeful.
- **On-screen text:** if any. Remember: add text in editing, not in the AI.

## Keep shots short
Most advert shots are 2 to 5 seconds. Generate clips at the shortest length the tool allows that still covers your shot (often 5 seconds) and trim in editing.

## Plan for consistency
If the same person or place appears in several shots, note it. You'll create one reference image of that character or location and reuse it (next lesson).

## A sample shot list (30-second salon advert)
1. 3 s, close-up: tired woman looking in a mirror, flat light.
2. 4 s, wide: bright, welcoming salon interior, morning light.
3. 5 s, medium: stylist braiding, hands working, focused.
4. 4 s, close-up: finished braids, slow turn.
5. 5 s, medium: woman smiling, walking out into the sunshine.
6. 5 s: end card with logo, prices and WhatsApp number (made in the editor).

> The end card should almost never be AI-generated video. Make it in your editor with your real logo and contact details.

## Your task
Turn your script into a shot list of 6 to 10 shots.
MD,
        ],
        [
            'module_title' => 'Module 3: Creating the visuals',
            'title' => 'Keyframes and consistent characters',
            'duration_minutes' => 13,
            'body' => <<<'MD'
The most reliable way to make AI video is **image first**: create a still image (a keyframe) for each shot, approve it, then animate it. Images are cheap and fast, so you can perfect the look before spending on video.

## Writing a good image prompt
Describe it like a photographer would:
- **Subject:** who or what, doing what.
- **Setting:** where, with key details.
- **Camera:** shot type, angle, lens feel ("close-up, shallow depth of field").
- **Light and mood:** "soft morning window light, warm and hopeful".
- **Style:** "photorealistic, natural skin texture, documentary style".

### Example
"Photorealistic medium shot of a young Zimbabwean woman tailor at a sewing machine in a small, tidy shop in Harare, fabric rolls on shelves behind her, soft morning light from a window, warm and focused mood, natural skin texture, 9:16 vertical."

## Keeping characters consistent
AI forgets what your character looked like between generations. Fix this with references:
1. Generate one strong **character reference** image (face clearly visible, plain background).
2. Use that image as a reference input for every other shot of that character. Most image tools support reference images.
3. Describe the same clothing every time ("wearing a mustard yellow blouse").
4. Do the same for a key **location**.

## Set the aspect ratio now
Generate keyframes in the shape you'll publish, usually 9:16 vertical. Converting later means cropping and losing parts of the image.

## Represent people well
Be specific and respectful about who you show. If your customers are Zimbabwean, say so in the prompt; generic prompts often default to people and places that don't look like your market.

> Review keyframes on your phone at full size. Look at hands, eyes, teeth and any text. Fix problems now: it's much cheaper than fixing them in video.

## Your task
Create a character reference and keyframes for at least three shots from your shot list.
MD,
        ],
        [
            'module_title' => 'Module 3: Creating the visuals',
            'title' => 'Turning images into video',
            'duration_minutes' => 13,
            'body' => <<<'MD'
Now you animate your approved keyframes. This is the expensive step, so be deliberate.

## Image-to-video prompts describe motion
The image already shows what things look like. The video prompt should describe **what moves and how the camera moves**:
- "Slow push-in towards her face as she looks up and smiles."
- "Her hands guide the fabric through the machine; camera stays still."
- "Gentle handheld feel, people walking past in the background."

Keep it to one or two simple actions. Asking for too much in 5 seconds creates warped, rushed movement.

## Camera moves that look professional
- **Push-in / pull-out:** slow move towards or away from the subject.
- **Pan:** turn left or right across a scene.
- **Orbit:** move around the subject.
- **Static:** camera still, subject moves. Often the most realistic.

## Avoid common problems
- **Morphing faces or hands:** use simpler movements, keep hands partly out of frame, or choose a better model for that shot.
- **Text going wrong:** avoid shots with readable signs; add text in editing.
- **Too much movement:** add "subtle", "slow", "gentle" to the prompt.

## Spend wisely
1. Test difficult shots on a fast, cheaper model first.
2. Use the best model only for the final version.
3. Turn off generated audio if you'll add your own voiceover and music. It often costs extra.
4. Don't re-run an identical prompt hoping for luck. Change something specific.

## Start and end frames
Some tools let you give both a first and a last image. Use this for transformations (before and after) or to control exactly where a camera move ends.

> Not every shot needs AI motion. A still image with a slow zoom added in your editor (the "Ken Burns" effect) looks great and costs nothing.

## Your task
Animate your three keyframes. Note the cost and what you'd change in each prompt.
MD,
        ],
        [
            'module_title' => 'Module 4: Sound',
            'title' => 'Natural voiceovers with AI',
            'duration_minutes' => 11,
            'body' => <<<'MD'
Voice carries more of the emotion than most people realise. A flat robotic voice ruins great visuals; a warm, natural one makes simple visuals feel premium.

## Choosing a voice
- Match the voice to your customer: warm and friendly for family products, confident and calm for professional services, energetic for youth brands.
- Choose an accent your audience trusts. A local Zimbabwean or Southern African English accent often connects better than an American or British one.
- Keep the same voice across your adverts so people start to recognise your brand.

## Getting natural delivery
- Write how people speak: contractions ("we're", "you'll"), short sentences.
- Use punctuation to control pace: commas for small pauses, full stops for longer ones, an ellipsis for a thoughtful pause.
- Generate line by line or section by section so you can redo one line without paying for the whole script again.
- Spell brand names and local words the way they sound if the voice mispronounces them.

## Voice changers and your own voice
If you prefer a real human performance, record yourself (or a team member) on a phone in a quiet room, then use a voice-changer tool to convert it into a polished voice. You keep the natural timing and emotion of a real person.

## Rights and consent
- Only clone or imitate a real person's voice with their written permission.
- Never imitate celebrities, politicians or other brands' voices.

> Record in a room with soft furnishings (curtains, a sofa, clothes in a wardrobe) to avoid echo. A good room matters more than an expensive microphone.

## Your task
Generate the voiceover for your 30-second script. Listen on your phone speaker and with earphones before you approve it.
MD,
        ],
        [
            'module_title' => 'Module 4: Sound',
            'title' => 'Music, sound effects and mixing',
            'duration_minutes' => 9,
            'body' => <<<'MD'
Music sets the mood and sound effects make scenes feel real. Mixed badly, they also drown out your message.

## Music
- Use royalty-free music or music generated by an AI music tool that grants commercial use. Read the licence.
- **Never use popular songs** you don't have the rights to. Platforms can mute your advert or reject it, and it's copyright infringement.
- Pick music that matches the script's energy. Many adverts start calm and build towards the call to action.

## Sound effects
Small sounds add a lot: a door opening, a phone notification, traffic, a sewing machine. Many AI tools and free libraries provide them.

## Mixing basics
- **Voice is king:** the voice must always be clear.
- Lower the music under the voice (often called "ducking"). Most editors can do this automatically.
- Keep levels steady between shots so nothing suddenly jumps.
- Check on a phone speaker: that's how most people will hear it.

## Remember the silent viewers
Many people scroll with sound off. Add captions for the voiceover and make sure the key message is also written on screen.

> A rough guide: voice clearly loudest, music well underneath it, and sound effects just noticeable. If you're unsure, turn the music down.

## Your task
Add music and at least one sound effect to your advert, then test it on a phone speaker.
MD,
        ],
        [
            'module_title' => 'Module 5: Editing and publishing',
            'title' => 'Editing it all together',
            'duration_minutes' => 12,
            'body' => <<<'MD'
Editing is where scattered clips become an advert. Free editors like CapCut and DaVinci Resolve do everything you need.

## The editing order
1. **Lay down the voiceover first.** It's your timeline's backbone.
2. **Place each shot under its line** of narration, trimming clips to fit.
3. **Cut on action or on the beat:** change shots when something moves or the music hits.
4. **Add transitions sparingly.** Simple cuts look the most professional; save fades for the beginning and end.
5. **Add on-screen text and captions.**
6. **Add music and sound effects**, then balance the levels.
7. **Build the end card:** logo, offer, price, WhatsApp number and website, held for 3 to 5 seconds.

## Pacing
- Most shots in a social advert last 2 to 4 seconds.
- The first 3 seconds decide whether people keep watching. Start with your strongest image, not your logo.
- Trim the dead frames at the start and end of every AI clip; they often contain the weakest motion.

## Colour consistency
Clips from different generations can look slightly different. Apply the same colour filter or adjustment to all of them so the advert feels like one piece.

## Review checklist
- Is the brand name clear and spelled correctly?
- Are the phone number and price correct? Check them twice.
- Any warped hands, faces or strange text?
- Does it make sense with the sound off?

> Export a test version and watch it on your phone as a customer would, in the feed, before final export.

## Your task
Edit your advert together and run through the review checklist.
MD,
        ],
        [
            'module_title' => 'Module 5: Editing and publishing',
            'title' => 'Formats for every platform: 9:16, 4:5, 1:1 and 16:9',
            'duration_minutes' => 10,
            'body' => <<<'MD'
The same advert needs different shapes for different places. Using the wrong shape wastes screen space and looks unprofessional.

## The main formats
- **9:16 vertical (1080 x 1920):** Reels, Stories, TikTok, YouTube Shorts and WhatsApp Status. The most important format for adverts today.
- **4:5 portrait (1080 x 1350):** the Facebook and Instagram feed. Takes up more of the screen than square.
- **1:1 square (1080 x 1080):** works almost everywhere, but is rarely the best choice.
- **16:9 landscape (1920 x 1080):** YouTube, websites, TV and presentations.

## Plan for the main format
Generate your keyframes in 9:16 if that's your main platform. You can then crop a 4:5 version from the middle. Cropping a vertical video out of a landscape one loses most of the picture.

## Safe zones
On vertical video, the platform's buttons, profile name and caption cover parts of the screen:
- Keep important text and faces out of roughly the **top 14%** and the **bottom 20 to 35%** of the frame.
- Keep a small margin on the left and right, especially on the right where the like and share buttons sit.
- Put your end-card details in the centre.

## Export settings
- MP4 (H.264), 30 frames per second.
- 1080 pixels on the short side.
- Keep the file under the platform's limit; most editors' "social media" presets are fine.

> When you run a Meta advert, upload a 9:16 and a 4:5 version together. Meta automatically uses the right one for each placement.

## Your task
Export your advert in 9:16 and 4:5, and check the safe zones on both.
MD,
        ],
        [
            'module_title' => 'Module 6: Doing it right',
            'title' => 'Honesty, rights and platform rules',
            'duration_minutes' => 10,
            'body' => <<<'MD'
AI makes it easy to create content that misleads, whether you mean to or not. Staying honest protects your customers, your reputation and your advert account.

## Don't mislead about your product
- If the advert shows a product, it should look like what customers will actually receive. If you use AI scenes, use your real product photo or footage for the product itself.
- Don't show results you can't deliver ("lose 10kg in a week", "guaranteed income").
- Fake reviews or AI "customers" giving testimonials are deceptive. Use real customers, with their permission.

## Label AI content when it matters
Meta, TikTok and YouTube ask you to label realistic AI-generated content in some cases, especially realistic people or events. When in doubt, label it. Viewers increasingly respect openness.

## Respect other people's rights
- **Trademarks and brands:** don't show other companies' logos, products or characters without permission. Avoid prompts that name brands.
- **Real people:** never generate realistic images or voices of real people (celebrities, politicians, competitors, anyone) without written consent.
- **Music and art:** only use material you have the rights to.
- **Copying:** don't recreate another company's advert, characters or style closely.

## Sensitive topics
Health, finance, politics, alcohol and similar topics have extra advertising rules. Read the platform's advertising policies before you advertise in these areas.

> A simple test: if a customer found out exactly how the advert was made, would they feel fooled? If yes, change it.

## Your task
Review your advert against this lesson. Fix anything that could mislead or that you don't have the rights to use.
MD,
        ],
        [
            'module_title' => 'Module 6: Doing it right',
            'title' => 'Your AI advert workflow, start to finish',
            'duration_minutes' => 8,
            'body' => <<<'MD'
Here is the whole process in one place. Save this lesson and follow it every time.

## The workflow
1. **Brief:** what you sell, to whom, where it runs, the one message.
2. **Script:** narration only, 15 to 45 seconds, hook first, call to action last. Time it aloud.
3. **Shot list:** one shot per line, 2 to 5 seconds each, noting characters and locations that repeat.
4. **References:** one image for each recurring character and location.
5. **Keyframes:** one approved image per shot, in your main aspect ratio. Experiment here, where it's cheap.
6. **Price check:** total up the video cost before generating.
7. **Animate:** one generation per shot, simple motion, audio off if you add your own.
8. **Voice:** generate section by section; fix only the lines that need it.
9. **Edit:** voice first, shots under the lines, text, captions, music, end card.
10. **Export:** 9:16 and 4:5, safe zones checked.
11. **Review:** honesty, rights, spelling, phone number and price.
12. **Publish and measure:** run it, track messages and sales, and improve the next one.

## Getting faster
- Save prompts that worked in a document so you can reuse them.
- Keep your character references and end card as templates.
- Make three short variations of the hook. Hooks change results more than anything else.

## Congratulations
You've finished the course. You can now plan, generate, voice, edit and publish AI video adverts without wasting credits.

> If you'd rather have it done for you, ZimboSocials' 3-day, 1-week and 1-month advert packages include a professionally made AI video advert, and we run the campaign too.
MD,
        ],
    ],
];
