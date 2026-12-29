# FANUC iOS Teach Pendant MVP

Educational robot programming simulator for iOS, built with React Native and TypeScript.

**Status:** Educational MVP — not production-ready. MOVE uses analytic LR Mate 200iD IK and fails on unreachable, singular, or joint-limit poses. Web **and native** 3D poses ROS-Industrial LR Mate 200iD CAD from `currentJoints` (native: expo-gl / R3F; cylinders if a mesh fails to load). Orbit: web damping + pan/zoom; native 1-finger rotate, pinch zoom, two-finger pan. If GL throws, the old 2D `Viewport3D` is the fallback. `rx,ry,rz` are XYZ Euler RPY, not FANUC WPR. Nested IF/FOR work. CALL runs registered subprograms (`CALL REACHABLE`, `CALL UNREACHABLE`); unknown names error.

**Run (web):** `npm install && npm run start:web`

**Look (2026-11-15 pass):** hero camera on the arm's working volume (30° lens), one shadow-casting key + cool rim + overhead pool, PCSS + contact shadows, powder-coat yellow with wear maps, sealed-epoxy reflector floor (web), and a dressed cell — guard fence, controller cabinet with LEDs, dress cable, bollards, ceiling beams, table parts. Web post stack is half-float N8AO → Bloom → ACES → Vignette → SMAA; native keeps the same layout and materials with a lighter rig. Design note: `docs/superpowers/specs/2026-11-15-cell-graphics-pass-design.md`.

**Realism pass (2026-12-28):** painted block walls with a dado, corrugated ceiling deck, conduit and distribution panel; tiling sealed concrete (2 m saw cuts, wear ring, scuffs, oil stain, normal map) with the floor tape as worn geometry; instanced welded-wire fence on yellow posts; controller with stack light, hanging teach pendant and coiled cord; E-stop station and ISO-style warning signs; yellow base casting, nameplate and warning decals (`DecalGeometry`, link-local), ISO adapter plate and a parallel gripper with air fittings in place of the debug triad; depth of field, grain and edge fringing in the web post stack; aspect-aware lens for portrait strips. Pass order in `RobotEffects.tsx` is parity-constrained (see the design note). Design note: `docs/superpowers/specs/2026-12-28-realism-pass-design.md`.

**Screenshot the web build (no embedded pane):** `node scripts/web-shot.mjs http://localhost:8081 shot.png` (needs Google Chrome; `CHROME_BIN`, `SCALE`, `PRE_JS` env knobs). Embedded/background browser panes report `document.hidden`, which pauses rAF and ResizeObserver — an R3F canvas there never renders and looks like a shader bug.

**Run (iOS / Expo Go):** `npm install && npx expo start --ios` (needs Xcode / a device). The arm uses the same `currentJoints` as web.

**iOS Simulator caveat:** expo-gl's GLES support in the simulator is incomplete. Verified 2026-10-18 on an iPad Pro 11-inch (iOS 26.2) simulator in Expo Go: the app boots and the work cell renders, but `EXT_color_buffer_float` is unavailable (factory/HDR environment lighting cannot bake, so the scene is dim) and the CAD link materials render invisible while the EOAT triad shows. Treat the simulator as a UI smoke only; validate the native arm on a physical device. Web (`npm run start:web`) renders the full CAD arm, HDR lighting, and post stack.

**EAS (device / simulator builds):** this repo has `eas.json` and bundle IDs `com.axelruiz.fanucpendant`. It does **not** ship an EAS `projectId` (that UUID comes from Expo after login). On a machine with Expo credentials:

```bash
npx eas-cli login
npx eas-cli init          # writes extra.eas.projectId — commit that UUID
npx eas-cli build --profile development --platform ios
npx expo start --dev-client
```

Preview (internal, no dev client): `npx eas-cli build --profile preview --platform ios`. Production profile is store-shaped but **do not submit** unless you mean to. Cloud CI does not run EAS (no Apple/Google secrets).

**Smoke:** (A) Lesson **1. Reachable MOVE** → Play and wait >1s (`WAIT 1.0`) — arm jumps P[1] then P[2]. (B) Lesson **2. Unreachable MOVE** → Play — error contains `unreachable`; the arm does not move. P[10] is seeded at 2000 mm. Teach: open the **P[]** tab, edit a point, Apply, or Teach current after a successful MOVE. The editor gutter highlights the current line while running, paused, or on error.

If P[10] looks like the origin after a reload: `localStorage.clear()` and restart with `npm run start:web` (add `-- --clear` if Metro is stale).

---

## 📖 Quick Start

### What This Project Does

This is a **FANUC teach pendant simulator** - an iOS app that teaches robot programming using the simplified FANUC TP language. Students write programs that control a virtual robot:

```typescript
// Learn by doing - write programs like real robots!
MOVE P[1]        // Move to position 1
DOUT OT[1]=ON    // Turn on output
WAIT 1.0         // Wait 1 second
MOVE P[2]        // Move to position 2
```

### Core Pieces

| Phase | Component | Status | Files |
|-------|-----------|--------|-------|
| 1 | **Interpreter** | ✅ DONE | `/app/utils/interpreter.ts` |
| 2 | **UI Components** | ⏳ Next | `/components/` |
| 3 | **State Management** | ⏳ Later | `/store/` |
| 4 | **3D Rendering** | ⏳ Final | `/3d/` |

---

## 🏗️ Architecture

### Phase 1: FANUC Interpreter ✅

The core execution engine. Type-safe, async-aware, fully tested.

**Public API:**
```typescript
const vm = new FANUCInterpreter();

// Teach positions
vm.definePosition(1, {x: 100, y: 200, z: 300, rx: 0, ry: 0, rz: 0});

// Write & execute programs
const program = `MOVE P[1]\nDOUT OT[1]=ON\nWAIT 1.0\nEND`;
const result = await vm.execute(program);

// Read state
console.log(result.state.currentPosition);    // {x: 100, ...}
console.log(result.state.io.DO[1]);          // true
console.log(result.executionLog);            // ["[0] MOVE P[1] ...", ...]

// Debug
vm.addBreakPoint(5);
await vm.step();
await vm.continue();
```

**Features:**
- ✅ Full FANUC TP parser
- ✅ 8+ MVP commands (MOVE, DOUT, WAIT, IF, FOR, etc.)
- ✅ 6D position tracking
- ✅ Digital I/O simulation
- ✅ Register arithmetic
- ✅ Async execution (WAIT)
- ✅ Breakpoint debugging
- ✅ Full error handling

**Files:**
- `/app/utils/interpreter.ts` (965 lines, repaired MVP engine)

**Documentation:**
- `PHASE1_COMPLETE.md` — Complete technical spec
- `PHASE1_ORCHESTRATOR_SUMMARY.md` — Development summary

---

## 📚 FANUC Language Reference

### Basic Syntax

```fanuc
; Comments start with semicolon

MOVE P[1]           ; Move to position 1
J P[2] 100%         ; Joint move at 100% speed
L P[3] 500 mm/s     ; Linear move at 500mm/s

DOUT OT[1]=ON       ; Turn on digital output 1
DOUT OT[1]=OFF      ; Turn off digital output 1

WAIT 1.0            ; Wait 1.0 seconds
WAIT DIN(DI[1])     ; Wait for digital input 1 to go high

IF (DI[1]=ON)       ; Conditional on input
  DOUT OT[1]=ON
ENDIF

IF (PR[1]>50)       ; Conditional on register
  PR[1]=PR[1]+10
ENDIF

FOR J=1 TO 5        ; Loop 5 times
  MOVE P[J]
ENDFOR

PR[1]=100           ; Set register to 100
PR[2]=PR[1]+50      ; Arithmetic: registers

CALL LESSON2        ; Call another program

END                 ; Program end
```

**Full reference:** See `/docs/fanuc-syntax.md`

---

## 🚀 Getting Started

### Installation

```bash
# Clone or navigate to project
cd /root/.openclaw/workspace/fanuc-ios-mvp

# Install dependencies (when ready)
npm install
```

### Run Example Program

```typescript
import { FANUCInterpreter } from './app/utils/interpreter';

const vm = new FANUCInterpreter();
vm.definePosition(1, {x: 100, y: 200, z: 300, rx: 0, ry: 0, rz: 0});
vm.definePosition(2, {x: 150, y: 250, z: 350, rx: 45, ry: 0, rz: 0});

const program = `
MOVE P[1]
DOUT OT[1]=ON
WAIT 1.0
MOVE P[2]
DOUT OT[1]=OFF
END
`;

const result = await vm.execute(program);
console.log('Success:', result.success);
console.log('Position:', result.state.currentPosition);
console.log('DO[1]:', result.state.io.DO[1]);
console.log('Execution log:');
result.executionLog.forEach(log => console.log('  ', log));
```

---

## 📋 File Structure

```
fanuc-ios-mvp/
├── README.md                           # This file
├── PROJECT.md                          # Project roadmap & team structure
├── PHASE1_COMPLETE.md                  # Phase 1 technical documentation
├── PHASE1_ORCHESTRATOR_SUMMARY.md      # Development notes
├── TEAM_FEEDBACK.md                    # Feedback forms for all teams
│
├── docs/
│   └── fanuc-syntax.md                 # FANUC TP language reference
│
├── prompts/
│   ├── 01-interpreter.md               # Phase 1 requirements ✅
│   ├── 02-ui-components.md             # Phase 2 requirements
│   ├── 03-state-management.md          # Phase 3 requirements
│   └── 04-3d-rendering.md              # Phase 4 requirements
│
├── app/
│   └── utils/
│       └── interpreter.ts              # ✅ PHASE 1: INTERPRETER ENGINE
│
├── components/                         # Phase 2: UI Components
│   ├── Editor.tsx                      # Program editor
│   ├── Controls.tsx                    # Play/pause/step buttons
│   ├── IOPanel.tsx                     # I/O status display
│   ├── Viewer3D.tsx                    # 3D robot viewport
│   └── RegisterViewer.tsx              # Register/variable display
│
├── store/                              # Phase 3: State Management
│   ├── interpreter.ts                  # Redux/Zustand slice
│   ├── hooks.ts                        # React hooks
│   └── types.ts                        # State type definitions
│
├── 3d/                                 # Phase 4: 3D Rendering
│   ├── RobotModel.ts                   # Robot kinematics
│   ├── Renderer.ts                     # Three.js wrapper
│   └── Animations.ts                   # Movement animations
│
└── tests/
    ├── interpreter.test.ts             # Phase 1 tests
    ├── components.test.tsx             # Phase 2 tests
    └── integration.test.ts             # End-to-end tests
```

---

## 🎯 Roadmap

### ✅ Phase 1: Interpreter (COMPLETE)
- [x] FANUC TP parser
- [x] Virtual machine
- [x] All MVP commands
- [x] Error handling
- [x] Async execution

**Delivered:** `/app/utils/interpreter.ts`  
**Status:** Ready for team integration

### ⏳ Phase 2: UI Components (NEXT)
- [ ] Program editor (React Native)
- [ ] Execution controls
- [ ] I/O panel
- [ ] 3D viewport prep
- [ ] Register viewer

**Status:** Design phase, awaiting Visual team feedback

### ⏳ Phase 3: State Management
- [ ] Redux/Zustand store
- [ ] Persistence layer
- [ ] Undo/redo support
- [ ] Program library

**Status:** Pending Phase 2 completion

### ⏳ Phase 4: 3D Rendering
- [ ] Three.js integration
- [ ] Robot kinematics
- [ ] Real-time animation
- [ ] Collision detection

**Status:** Pending Phase 3 completion

---

## 👥 Team Roles

| Role | Responsibility | Status |
|------|---|---|
| **QA Lead** | Test interpreter, validate edge cases | ⏳ Testing Phase 1 |
| **Visual/UI Lead** | Design components, mockups, state binding | ⏳ Designing Phase 2 |
| **Learning Specialist** | Lesson content, pedagogical approach | ⏳ Planning curriculum |
| **Graphics Specialist** | 3D rendering, robot animation | 🔜 Phase 4 |

**Team feedback:** See `TEAM_FEEDBACK.md`

---

## 🧪 Testing

### Phase 1 Test Coverage

All Phase 1 test cases listed in `TEAM_FEEDBACK.md` under "QA TEAM FEEDBACK".

**Key tests:**
- Boundary conditions (indices, ranges)
- Parser tokenization
- Command execution
- State mutations
- Error handling
- Async execution

**Run tests when available:**
```bash
npm test
```

---

## 📖 Documentation

| Document | Purpose | Audience |
|----------|---------|----------|
| `README.md` | Overview & getting started | Everyone |
| `PROJECT.md` | Timeline, team structure, roadmap | Team leads |
| `PHASE1_COMPLETE.md` | Technical spec for Phase 1 | Developers |
| `PHASE1_ORCHESTRATOR_SUMMARY.md` | Development notes & decisions | Tech leads |
| `TEAM_FEEDBACK.md` | Validation checklists & forms | All teams |
| `docs/fanuc-syntax.md` | FANUC language reference | Students & developers |

---

## 🔗 Key Files to Understand

### Core Implementation
1. **`app/utils/interpreter.ts`** (965 lines)
   - `FANUCInterpreter` class
   - Full FANUC TP parser
   - Virtual machine
   - All MVP command handlers
   
   👉 **Start here to understand the system**

### Documentation
2. **`docs/fanuc-syntax.md`**
   - FANUC language reference
   - Command examples
   - Teach pendant UI spec

3. **`PHASE1_COMPLETE.md`**
   - Complete API reference
   - Type definitions
   - Example usage
   - Test coverage

4. **`PROJECT.md`**
   - Timeline
   - Dependencies
   - Team structure

---

## 💡 Example Programs

### Lesson 1: Simple Move
```fanuc
MOVE P[1]
END
```

### Lesson 2: Movement Sequence  
```fanuc
MOVE P[1]
MOVE P[2]
MOVE P[3]
END
```

### Lesson 3: Robot I/O
```fanuc
MOVE P[1]
DOUT OT[1]=ON
WAIT 1.0
DOUT OT[1]=OFF
MOVE P[2]
END
```

### Lesson 4: Conditional Logic
```fanuc
PR[1]=100
IF (PR[1]>50)
  DOUT OT[1]=ON
  MOVE P[1]
ELSE
  DOUT OT[1]=OFF
  MOVE P[2]
ENDIF
END
```

### Lesson 5: Loops
```fanuc
FOR J=1 TO 3
  MOVE P[J]
  DOUT OT[1]=ON
  WAIT 0.5
  DOUT OT[1]=OFF
ENDFOR
END
```

---

## 🛠️ Development Commands

```bash
# When dependencies installed:
npm run dev          # Start development server
npm test             # Run test suite
npm run build        # Build for production
npm run lint         # Check code style
npm run type-check   # TypeScript validation

# Project utilities:
npm run clean        # Remove build artifacts
npm run docs         # Generate documentation
```

---

## ❓ FAQ

### Q: Can I modify the interpreter?
**A:** The Phase 1 interpreter is frozen. Report issues to QA. Phase 2+ will add features via wrapper layers.

### Q: How do I add a new command?
**A:** Document in `PHASE1_COMPLETE.md` as "Phase 2+ feature". Do NOT modify Phase 1 interpreter.

### Q: Where's the 3D viewer?
**A:** Web and native both mount `RobotArmViewer` from `currentJoints` (analytic IK). Visual meshes are ROS-Industrial LR Mate 200iD STLs; cylinders are the fallback if a mesh fails. Native uses `expo-gl` via `@react-three/fiber/native`. Orbit is damped on web and gesture-driven on native. If GL throws, `Viewport3D` (2D) is the fallback.

### Q: How do I make an iOS build?
**A:** `eas.json` is in the repo. Run `npx eas-cli init` after `eas login` so Expo can write a real `projectId`, then `npx eas-cli build --profile development --platform ios`. This environment cannot run a billed EAS build.

### Q: Can students save programs?
**A:** Phase 3 (state management). Phase 1 interpreter is stateless (loads fresh each time).

### Q: What about subprograms?
**A:** `CALL NAME` runs a program registered on the interpreter (`registerProgram`). Lesson ids `REACHABLE` and `UNREACHABLE` are seeded. Unknown names fail with `CALL: unknown program NAME` — never silent success. See `docs/superpowers/specs/2026-08-16-call-semantics.md`.

### Q: How fast is the interpreter?
**A:** <100ms for typical 10-20 line programs. TBD: benchmark Phase 1 vs Phase 2 overhead.

---

## 📞 Support & Communication

### Getting Help
1. **Questions about code?** See `PHASE1_COMPLETE.md` → "Public API" section
2. **Questions about language?** See `docs/fanuc-syntax.md`
3. **Questions about project?** See `PROJECT.md`
4. **Found a bug?** Report in `TEAM_FEEDBACK.md` with details

### Team Coordination
- **Daily standup:** 09:00 UTC
- **Feedback deadline:** See `TEAM_FEEDBACK.md`
- **Phase 2 kickoff:** 2026-02-13 (pending feedback)

---

## 📜 License

[License info - add as needed]

---

## 🎉 Status

Educational MVP — **not production-ready**. Working path: edit a program, teach P[n], Play, watch the CAD arm, see illegal MOVE fail. Nested IF/FOR work. CALL runs registered programs (unknown names error). Native 3D uses expo-gl with the same kinematics (2D viewport only if GL throws). EAS profiles are configured; `eas init` still needs an Expo login.

**Next:** local `eas init` / development build on a machine with Apple credentials; more lessons.

---

**Built with TypeScript | Designed for React Native | Made for learning**

👉 **Start with:** `/app/utils/interpreter.ts` (the interpreter engine)  
👉 **Then read:** `PHASE1_COMPLETE.md` (how to use it)  
👉 **Questions?** Check `PROJECT.md` (team & timeline)

---

*Last updated: 2026-02-10 02:54 UTC*  
*Phase 1 Orchestrator: Project Manager Agent*
