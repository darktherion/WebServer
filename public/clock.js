// Dato og klokke nederst på siden (settes når siden lastes, oppdateres ikke av seg selv)
(function () {
  let clock = document.getElementById('clock');
  if (!clock) {
    clock = document.createElement('footer');
    clock.id = 'clock';
    document.body.append(clock);
  }
  function tick() {
    const now = new Date();
    const date = now.toLocaleDateString('nb-NO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const time = now.toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    clock.textContent = `${date.charAt(0).toUpperCase() + date.slice(1)} · ${time}`;
  }
  tick();
})();
