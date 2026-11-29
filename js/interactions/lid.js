// Lid interaction.
// Supports attaching a loose lid and removing an attached lid.
// Removal moves the actual SVG lid, not a separate HTML copy.

import { attachDrag } from '../drag.js';

const SNAP_PX = 24;
const SNAP_MS = 300;
const REMOVE_DISTANCE = 18;

let ctx = null;

export function start(itemEl, state, onDone, opts) {
    stop();

    if (!opts.cap) return;

    if (opts.mode === 'remove') {
        startRemoval(itemEl, state, onDone);
    } else {
        startAttachment(itemEl, state, onDone, opts);
    }
}

export function auto() {
    if (!ctx) return;

    if (ctx.mode === 'remove') {
        ctx.completed = true;
        finish();
    } else {
        putOn();
    }
}

export function stop() {
    if (!ctx) return;

    clearTimeout(ctx.timer);
    ctx.drag?.stop();

    // Clean up the direct SVG pointer interaction.
    if (ctx.originalCap) {
        const cap = ctx.originalCap;

        cap.removeEventListener('pointerdown', ctx.onDown);
        cap.removeEventListener('pointermove', ctx.onMove);
        cap.removeEventListener('pointerup', ctx.onUp);
        cap.removeEventListener('pointercancel', ctx.onCancel);

        // If removal was cancelled, put the original lid back.
        if (!ctx.completed) {
            if (ctx.originalTransform === null) {
                cap.removeAttribute('transform');
            } else {
                cap.setAttribute('transform', ctx.originalTransform);
            }
        }

        cap.style.cursor = '';
        cap.style.touchAction = '';
        cap.style.pointerEvents = '';
    }

    ctx.capEl?.remove();
    ctx.target?.remove();

    ctx = null;
}

// --------------------------------------------------
// Attach a loose lid (existing plastic-bottle logic)
// --------------------------------------------------

function startAttachment(itemEl, state, onDone, opts) {
    if (state.lid !== false) return;

    const [x, y, w, h] = opts.cap;

    const neck = {
        left: `${((x + w / 2) / 120) * 100}%`,
        top: `${((y + h / 2) / 120) * 100}%`
    };

    const capEl = document.createElement('div');
    capEl.className = 'cap draggable is-loose';
    capEl.setAttribute('aria-hidden', 'true');
    capEl.innerHTML = opts.capSvg;

    const svg = capEl.firstElementChild;

    if (svg) {
        svg.style.width =
            `${(itemEl.getBoundingClientRect().width * (w + 4)) / 120}px`;
    }

    const target = document.createElement('div');
    target.className = 'neck-target';
    target.setAttribute('aria-hidden', 'true');

    Object.assign(target.style, {
        ...neck,
        width: `${SNAP_PX * 2}px`,
        height: `${SNAP_PX * 2}px`
    });

    itemEl.append(target, capEl);

    ctx = {
        mode: 'attach',
        itemEl,
        capEl,
        target,
        neck,
        onDone,
        ...opts,
        timer: 0
    };

    ctx.drag = attachDrag(capEl, {
        targets: [target],
        onDrop: putOn
    });
}

// --------------------------------------------------
// Remove the actual SVG lid (glass-jar logic)
// --------------------------------------------------

function startRemoval(itemEl, state, onDone) {
    if (state.lid !== true) return;

    // This is the actual lid drawn on the jar.
    const cap = itemEl.querySelector('.prep-cap');
    const svg = cap?.ownerSVGElement;

    if (!cap || !svg) {
        console.warn('Could not find the jar lid (.prep-cap) to remove.');
        return;
    }

    const originalTransform = cap.getAttribute('transform');

    ctx = {
        mode: 'remove',
        originalCap: cap,
        originalTransform,
        onDone,
        completed: false,
        gesture: null,
        timer: 0
    };

    // The lid must receive pointer events instead of starting the jar drag.
    cap.style.pointerEvents = 'all';
    cap.style.touchAction = 'none';
    cap.style.cursor = 'grab';

    function onDown(e) {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        if (ctx?.gesture) return;

        e.preventDefault();
        e.stopPropagation();

        cap.setPointerCapture(e.pointerId);

        ctx.gesture = {
            pointerId: e.pointerId,
            startX: e.clientX,
            startY: e.clientY
        };

        cap.style.cursor = 'grabbing';
    }

    function onMove(e) {
        const gesture = ctx?.gesture;

        if (!gesture || gesture.pointerId !== e.pointerId) return;

        e.preventDefault();
        e.stopPropagation();

        const dx = e.clientX - gesture.startX;
        const dy = e.clientY - gesture.startY;

        // Convert screen movement to the SVG's 120 x 120 coordinate system.
        const rect = svg.getBoundingClientRect();

        const svgDx = dx * 120 / Math.max(rect.width, 1);
        const svgDy = dy * 120 / Math.max(rect.height, 1);

        cap.setAttribute('transform', `translate(${svgDx} ${svgDy})`);
    }

    function onUp(e) {
        const gesture = ctx?.gesture;

        if (!gesture || gesture.pointerId !== e.pointerId) return;

        e.preventDefault();
        e.stopPropagation();

        const dx = e.clientX - gesture.startX;
        const dy = e.clientY - gesture.startY;
        const distance = Math.hypot(dx, dy);

        if (distance >= REMOVE_DISTANCE) {
            // The lid has been dragged away. Update the item state.
            ctx.completed = true;
            finish();
        } else {
            // A click or very small movement is not enough to remove it.
            cap.removeAttribute('transform');

            if (originalTransform !== null) {
                cap.setAttribute('transform', originalTransform);
            }

            ctx.gesture = null;
            cap.style.cursor = 'grab';
        }
    }

    function onCancel(e) {
        if (ctx?.gesture?.pointerId !== e.pointerId) return;

        cap.removeAttribute('transform');

        if (originalTransform !== null) {
            cap.setAttribute('transform', originalTransform);
        }

        ctx.gesture = null;
        cap.style.cursor = 'grab';
    }

    ctx.onDown = onDown;
    ctx.onMove = onMove;
    ctx.onUp = onUp;
    ctx.onCancel = onCancel;

    cap.addEventListener('pointerdown', onDown);
    cap.addEventListener('pointermove', onMove);
    cap.addEventListener('pointerup', onUp);
    cap.addEventListener('pointercancel', onCancel);
}

// --------------------------------------------------
// Put the loose lid back on (plastic-bottle logic)
// --------------------------------------------------

function putOn() {
    if (ctx.isBlocked?.()) {
        ctx.onBlocked?.();
        return;
    }

    ctx.drag?.stop();
    ctx.drag = null;

    const cap = ctx.capEl;

    cap.classList.remove('is-loose', 'draggable');
    cap.classList.add('on-neck');

    Object.assign(cap.style, ctx.neck);

    ctx.timer = setTimeout(
        finish,
        ctx.reducedMotion ? 0 : SNAP_MS
    );
}

// --------------------------------------------------
// Finish and notify the mode
// --------------------------------------------------

function finish() {
    if (!ctx) return;

    const done = ctx.onDone;

    stop();
    done();
}