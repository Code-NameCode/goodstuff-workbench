# Composer image generation

Select **Generate images** beside the attachment button to switch the composer into image mode. The blue border and prompt hint show when the mode is active. Sending submits the description to the host, which requests an image from the [Pollinations Classic API](https://gen.pollinations.ai/docs/tag/quick-start).

Classic requires no key. Pollinations documents a limit of one image every 45 seconds per IP and a maximum fitted size of 768 × 768. The host also limits requests and validates the returned image. Failed or cancelled requests can be retried using the original prompt.

The host saves the image in chat storage and, when a project is selected, in the project's `generated-images/` folder. Each project copy has a unique filename. If the project copy fails, the chat image remains available and the chat shows a warning. Deleting a chat removes its stored image and leaves the project copy in place.

Desktop and host-connected mobile use the same authenticated host route. Standalone Android and PWA clients do not include image mode. Prompts are sent to Pollinations by the host.

Run `node --test tests/pollinations-images.test.mjs` for the mocked service and host tests. After building, `node tests/ui-pollinations-images.mjs` checks the composer and responsive host UI using a local mock.
