// Weather: showers roll in and out at seeded intervals, and a gentle wind sways the trees. Rain makes
// fires burn their fuel faster and dims the world, so a wet night is a hungrier one for wood.

export function createWeather() {
  return { rain: 0, target: 0, timer: 50, wind: 0.4, windTarget: 0.4 };
}

export function updateWeather(weather, rng, dt) {
  weather.timer -= dt;
  if (weather.timer <= 0) {
    const showers = rng.chance(0.38);
    weather.target = showers ? rng.range(0.45, 1) : 0;
    weather.windTarget = showers ? rng.range(0.7, 1.2) : rng.range(0.15, 0.6);
    weather.timer = showers ? rng.range(25, 50) : rng.range(45, 95);
  }
  weather.rain += (weather.target - weather.rain) * Math.min(1, dt * 0.25);
  weather.wind += (weather.windTarget - weather.wind) * Math.min(1, dt * 0.2);
}

export function weatherLabel(weather) {
  if (weather.rain > 0.7) return 'Storm';
  if (weather.rain > 0.25) return 'Rain';
  if (weather.wind > 0.8) return 'Windy';
  return 'Clear';
}
