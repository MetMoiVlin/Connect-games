# Working with the game owner

This brief records the owner's expressed preferences from the project's development conversations. Treat it as a starting point and ask when a new request is ambiguous; the owner's current instructions take precedence.

## Working style

- Develop ideas step by step. For visual changes, prepare a working demo first and let the owner interact with it. Expect several rounds of small adjustments. Do not publish visual changes to the live game until the owner approves the demo.
- Explain choices and limitations in clear, plain language: what players will see, how it works, and what has been checked. When something feels wrong, investigate the cause and use research or examples where helpful.
- Be proactive: inspect the existing implementation, make the requested changes, run appropriate checks, and show a concrete result. Keep the owner informed about progress and remaining uncertainty.
- Preserve existing features unless asked to change them. Do not present a demo, a syntax check or a successful upload as proof that every part of the live game works.

## Design direction

- The world is a pixel-art dungeon descent. Word Chain is the main game; Ladder of Words is another challenge in the same world. The owner likes dark navy, stone walls, subtle blue light and restrained atmospheric details.
- The word chain should look connected and weighted. The player uses silver links; the computer uses blue links. The newest word has a soft gold glow, and links land with a metallic clink.
- Movement should be gentle and believable: a sideways ripple travels upward and becomes weaker. Keep words readable. The owner prefers a single elongated metal connector between word links, positioned over the edges.
- The word-entry box is below the chain. The shaft retains its full height with approximately five visible words and some darkness below the newest link. Preserve the infrequent water drops and the overall approved visual style unless requested otherwise.

## Gameplay and reliability

- Players may use valid, allowed words in their selected topics and word types regardless of the computer's CEFR setting. The computer should favour familiar words at easier levels and become more challenging at higher levels. Explain gaps or errors in the dictionary and CEFR labels rather than claiming they are complete.
- Preserve the independent hosting, shared dictionary, editor controls and offline experience. Explain how a proposed change affects them.
- For source, deployment and recovery information, see [README.md](README.md). The live database and Cloudflare/Firebase account access require separate protection; GitHub alone is not a complete recovery plan.
