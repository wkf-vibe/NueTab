import type { AppContext } from './context';
import { showToast } from './ui';

export class WeatherController {
  constructor(private ctx: AppContext) {}

  async searchCity(): Promise<void> {
    const input = document.getElementById('city-search') as HTMLInputElement | null;
    const q = input?.value.trim();
    if (!q) return;
    try {
      const res = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=1&language=zh&format=json`
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as {
        results?: Array<{ name: string; latitude: number; longitude: number }>;
      };
      if (data.results?.length) {
        const c = data.results[0];
        this.ctx.data.settings.weather = { city: c.name, lat: c.latitude, lon: c.longitude };
        await this.ctx.save();
        await this.getWeather();
        showToast(`已切换城市为 ${c.name}`, 'success');
      } else {
        showToast('未找到该城市', 'error');
      }
    } catch {
      showToast('网络错误，请重试', 'error');
    }
  }

  async getWeather(): Promise<void> {
    const { lat, lon, city } = this.ctx.data.settings.weather;
    const cityLbl = document.getElementById('curr-city-lbl');
    if (cityLbl) cityLbl.textContent = `当前: ${city}`;

    const el = document.getElementById('weather');
    if (!el) return;

    try {
      const res = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true`
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const d = (await res.json()) as {
        current_weather?: { temperature: number; weathercode: number };
      };
      if (d.current_weather) {
        const t = Math.round(d.current_weather.temperature);
        const code = d.current_weather.weathercode;
        let icon = '☀️';
        if (code > 3) icon = '☁️';
        if (code > 45) icon = '🌧️';
        if (code > 71) icon = '❄️';

        el.textContent = '';
        el.append(document.createTextNode(`${icon} ${t}°C `));
        const citySpan = document.createElement('span');
        citySpan.style.opacity = '0.6';
        citySpan.style.marginLeft = '5px';
        citySpan.textContent = city;
        el.appendChild(citySpan);
      }
    } catch {
      el.textContent = '天气获取失败';
    }
  }
}
