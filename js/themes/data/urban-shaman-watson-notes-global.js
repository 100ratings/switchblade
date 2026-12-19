/**
 * @file urban-shaman-watson-notes-global.js
 * @purpose Watson NOTE + peek lines for urban_shaman (50 cells; order matches urban-shaman.js items). Loaded before app modules.
 */
(function (w) {
  var NOTES = [
    { keyword: "Splendor", sentence: "A cardboard kingdom rises from a puddle." },
    { keyword: "Liminality", sentence: "A face fades into the static." },
    { keyword: "Vigilance", sentence: "Electric eyes wink at the secrets." },
    { keyword: "Primal", sentence: "Raw flesh glows red beneath the neon." },
    { keyword: "Potential", sentence: "A silver tooth waits to bite into a lock." },
    { keyword: "Defiance", sentence: "Ink whiskers twitch with the rhythm." },
    { keyword: "Rhythm", sentence: "A glowing palm high-fives the pulse." },
    { keyword: "Alchemy", sentence: "The alley's heart consumes the waste." },
    { keyword: "Kaleidoscope", sentence: "Shards of the sun scatter." },
    { keyword: "Binding", sentence: "Iron circles hold fast." },
    { keyword: "Pulse", sentence: "Fizzy rebellion pops." },
    { keyword: "Entropy", sentence: "Digital embers count the pulse." },
    { keyword: "Nest", sentence: "Blue silk finds a thorny throne for a moment." },
    { keyword: "Value", sentence: "Copper weight trembles before the rush." },
    { keyword: "Signal", sentence: "Tangled spaghetti lines hum with electric." },
    { keyword: "Survival", sentence: "Gray wings descend for a circle of doughy pleasure." },
    { keyword: "Repose", sentence: "Velvet thrones decay in the kingdom of apathy." },
    { keyword: "Portal", sentence: "Wire gates whisper secrets to the spirit." },
    { keyword: "Toxicity", sentence: "Rust and bone whisper a warning." },
    { keyword: "Ticket", sentence: "A paper bird prepares to fly." },
    { keyword: "Rebel", sentence: "Green fingers reach for the sky." },
    { keyword: "Impact", sentence: "Clear plastic waits for the storm." },
    { keyword: "Carnival", sentence: "Chalk letters invite the world to a sip." },
    { keyword: "Persistence", sentence: "Pink ink screams against the silence." },
    { keyword: "Threshold", sentence: "The shadows hide a secret party." },
    { keyword: "Zenith", sentence: "A human rocket launches into the ozone." },
    { keyword: "Chance", sentence: "Paper kings stare down the ash." },
    { keyword: "Muse", sentence: "Paper eyes sparkle with the ghost of a thousand pleasures." },
    { keyword: "Oxygen", sentence: "Spray-paint lungs inhale the fumes." },
    { keyword: "Beacon", sentence: "Neon fabric glows with the warmth of valor." },
    { keyword: "Oracle", sentence: "Wet headlines dissolve under the weight of nostalgia." },
    { keyword: "Cipher", sentence: "Foggy glass preserves a secret code." },
    { keyword: "Velocity", sentence: "Chrome and rust rest in the shadow." },
    { keyword: "Balance", sentence: "Heavy pans tilt toward the blue light." },
    { keyword: "Hive", sentence: "Yellow windows wink in a shared code." },
    { keyword: "Fate", sentence: "A crumpled dream sits on the iron of loss." },
    { keyword: "Soul", sentence: "Warm fur meets a gentle soul." },
    { keyword: "Ascension", sentence: "Laces tied tight to the vibration." },
    { keyword: "Totem", sentence: "A smiling bone guards the voltage." },
    { keyword: "Aftermath", sentence: "Green glass spills the dregs." },
    { keyword: "Pulse", sentence: "Electric gas burns through the dark." },
    { keyword: "Titan", sentence: "A steel giraffe nibbles on the sky." },
    { keyword: "Impact", sentence: "A frozen web captures the cold." },
    { keyword: "Nebula", sentence: "Pavement rainbows swirl in a liquid dream." },
    { keyword: "Levity", sentence: "A yellow face bounces with the spirit." },
    { keyword: "Finality", sentence: "Newsprint prophecies rest in the dirt." },
    { keyword: "Voyage", sentence: "The whole world waits for a new kind of gratitude." },
    { keyword: "Ruin", sentence: "Golden porcelain shatters to reveal a hollow pride." },
    { keyword: "Gloss", sentence: "Paper violence stares back." },
    { keyword: "Bullseye", sentence: "A red feather lands soft in a bed." },
  ];
  w.__urbanShamanWatsonNotes = {
    get: function (itemLabel, themeItems) {
      if (!themeItems || !itemLabel) return null;
      var idx = themeItems.indexOf(itemLabel);
      if (idx === -1) return null;
      return NOTES[idx] || null;
    },
  };
})(typeof window !== "undefined" ? window : globalThis);
