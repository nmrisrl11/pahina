# Third-party notices

## Agent skills and UI code

| Material                                                                                    | Source and license                                                                                                                      |
| ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| UI primitives and shadcn skill                                                              | [shadcn/ui, MIT](https://github.com/shadcn-ui/ui/blob/main/LICENSE.md)                                                                  |
| break-ui, emil-design-eng, fix-layout-shift, gestures, mobile-native, and remove-animations | [Emil Kowalski’s skills, MIT](https://github.com/emilkowalski/skills/blob/f2a50de0df80919bea4a498af1c7d2b38bce5ebf/LICENSE)             |
| frontend-a11y                                                                               | [ECC, MIT](https://github.com/affaan-m/ECC/blob/4adeee6732a12d1540f49a4d50a38ce8c97f9a53/LICENSE)                                       |
| vercel-react-best-practices and web-design-guidelines                                       | [Vercel Agent Skills, MIT](https://github.com/vercel-labs/agent-skills/blob/5a37a6329fbad3666c3207392a6a7c0110e92efb/README.md#license) |
| frontend-design                                                                             | [Anthropic, Apache 2.0](.agents/skills/frontend-design/LICENSE.txt)                                                                     |

The [skills lockfile](skills-lock.json) records the exact sources and revisions. Dependencies and fonts are distributed with their own license files.

## PDF export

- The PDF worker uses [brotli-dec-wasm](https://github.com/ustclug-dev/brotli-dec-wasm) to decompress the renderer. Its [MIT license](public/licenses/brotli-dec-wasm.txt) ships with the app.

### Fonts

- Liberation Sans and Liberation Serif are distributed under the [SIL Open Font License 1.1](src/lib/exporters/fonts/OFL.txt), with their [original author list](src/lib/exporters/fonts/AUTHORS).
- Pahina builds TrueType subsets from [Fontsource Noto Sans SC](https://fontsource.org/fonts/noto-sans-sc) and includes its SIL Open Font License in the generated font directory.

## MIT notices for shadcn/ui, Emil Kowalski’s skills, and ECC

Copyright (c) 2023 shadcn

Copyright (c) 2026 Emil Kowalski

Copyright (c) 2026 Affaan Mustafa

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
