import { hasExtensionStorage, storageGet, storageSet } from './browser';
import type { AppContext } from './context';
import { WEATHER_CACHE_KEY } from './storage';
import type { WeatherCache } from './types';
import { showToast } from './ui';

const WEATHER_TTL_MS = 30 * 60 * 1000;

export class WeatherController {
  private weatherSeq = 0;

  constructor(private ctx: AppContext) {}

  private async readCache(): Promise<WeatherCache | null> {
    try {
      if (hasExtensionStorage()) {
        const res = await storageGet<{ nuetab_weather_cache?: WeatherCache }>([WEATHER_CACHE_KEY]);
        return res[WEATHER_CACHE_KEY] || null;
      }
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(WEATHER_CACHE_KEY);
        return raw ? (JSON.parse(raw) as WeatherCache) : null;
      }
    } catch {
      return null;
    }
    return null;
  }

  private async writeCache(cache: WeatherCache): Promise<void> {
    try {
      if (hasExtensionStorage()) {
        await storageSet({ [WEATHER_CACHE_KEY]: cache });
      } else if (typeof localStorage !== 'undefined') {
        localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(cache));
      }
    } catch {
      // ignore cache write error
    }
  }

  private renderWeather(el: HTMLElement, city: string, temperature: number, code: number): void {
    const t = Math.round(temperature);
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
        await this.getWeather(true);
        showToast(`已切换城市为 ${c.name}`, 'success');
      } else {
        showToast('未找到该城市', 'error');
      }
    } catch {
      showToast('网络错误，请重试', 'error');
    }
  }

  async getWeather(forceRefresh = false): Promise<void> {
    const seq = ++this.weatherSeq;
    const { lat, lon, city } = this.ctx.data.settings.weather;
    const cityLbl = document.getElementById('curr-city-lbl');
    if (cityLbl) cityLbl.textContent = `当前: ${city}`;

    const el = document.getElementById('weather');
    if (!el) return;

    let renderedFromCache = false;
    if (!forceRefresh) {
      const cached = await this.readCache();
      if (seq !== this.weatherSeq) return;
      if (
        cached &&
        cached.city === city &&
        Number.isFinite(cached.lat) &&
        Number.isFinite(cached.lon) &&
        Number.isFinite(cached.temperature) &&
        Number.isFinite(cached.weathercode) &&
        Number.isFinite(cached.updatedAt) &&
        Math.abs(cached.lat - lat) < 0.01 &&
        Math.abs(cached.lon - lon) < 0.01
      ) {
        this.renderWeather(el, cached.city, cached.temperature, cached.weathercode);
        renderedFromCache = true;
        if (Date.now() - cached.updatedAt < WEATHER_TTL_MS) {
          return;
        }
      }
    }

    try {
      const res = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true`
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const d = (await res.json()) as {
        current_weather?: { temperature: number; weathercode: number };
      };
      if (seq !== this.weatherSeq) return;
      if (
        d.current_weather &&
        Number.isFinite(d.current_weather.temperature) &&
        Number.isFinite(d.current_weather.weathercode)
      ) {
        this.renderWeather(el, city, d.current_weather.temperature, d.current_weather.weathercode);
        await this.writeCache({
          city,
          lat,
          lon,
          temperature: d.current_weather.temperature,
          weathercode: d.current_weather.weathercode,
          updatedAt: Date.now(),
        });
      }
    } catch {
      if (seq === this.weatherSeq && !renderedFromCache) {
        el.textContent = '天气获取失败';
      }
    }
  }
}
