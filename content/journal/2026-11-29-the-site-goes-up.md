---
title: The site goes up
date: 2026-11-29
summary: "Started BBU's site from scratch: a planet, a probe made of particles, and a page for every module."
tags: [build, web, webgl]
links:
  - label: Source
    url: https://github.com/Onkarbytes
failures:
  - what: "The first planet looked washed out"
    why: "Colours were authored in one colour space and rendered in another."
    status: fixed
    area: Rendering
  - what: "Film grain made every white surface sparkle"
    fix: "The film grain was removed."
    status: fixed
    area: Rendering
  - what: "The sun lit the wrong side of the planet, three times"
    why: "It was aimed by intuition."
    fix: "In the end it was aimed by raycasting from the camera."
    status: fixed
    area: Rendering
---

The first entry is the site you're reading.

It started over from a blank folder. The landing is a stylised planet with a probe in orbit. Scrolling dives into the probe, which assembles itself from 76,000 particles, gets shattered by a debris strike, and comes back as an exploded diagram. Each module of that diagram is a door into a section of the site.

## What got built

- A procedural low-poly planet: terrain from layered noise, an ocean, city lights that only come on at night, and an atmosphere that glows along the sunset line.
- The probe twice: once as a detailed model with real materials (gold foil, solar cells, a finned power core), and once as particles that can be broken apart with physics.
- Scroll-driven sections below it, and these module pages.

## What broke

- The first planet looked washed out. Colours were authored in one colour space and rendered in another.
- Film grain made every white surface sparkle, so it was removed.
- The sun was first aimed by intuition and lit the wrong side of the planet three times. In the end it was aimed by raycasting from the camera.

## What's understood now

Lighting a scene is geometry, not taste. When something looks wrong, measure what the camera actually sees before changing numbers.
