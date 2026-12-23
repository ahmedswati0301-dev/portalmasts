import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Clock3, CloudSun, Droplets, LoaderCircle, MapPin, RefreshCw, Wind } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

type MemberLocation = {
  latitude: number;
  longitude: number;
  city: string;
  country: string;
  manual: boolean;
};

type WeatherReading = {
  temperature: number;
  humidity: number;
  windSpeed: number;
  condition: string;
};

type WeatherResponse = {
  current?: {
    temperature_2m?: number;
    relative_humidity_2m?: number;
    wind_speed_10m?: number;
    weather_code?: number;
  };
  timezone?: string;
};

type GeocodingResult = {
  latitude: number;
  longitude: number;
  name: string;
  country: string;
  country_code?: string;
};

const WEATHER_REFRESH_MS = 20 * 60 * 1000;
const DEFAULT_TIME_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
const FALLBACK_TIME_ZONES = [
  "Pacific/Auckland",
  "Australia/Sydney",
  "Australia/Adelaide",
  "Asia/Tokyo",
  "Asia/Shanghai",
  "Asia/Singapore",
  "Asia/Bangkok",
  "Asia/Kolkata",
  "Asia/Dubai",
  "Asia/Riyadh",
  "Europe/Moscow",
  "Europe/Istanbul",
  "Europe/Paris",
  "Europe/London",
  "Africa/Cairo",
  "Africa/Johannesburg",
  "America/Sao_Paulo",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "America/Toronto",
];

const TIME_ZONES = (() => {
  const supported =
    typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [];
  return Array.from(
    new Set([
      DEFAULT_TIME_ZONE,
      "UTC",
      ...(supported.length > 0 ? supported : FALLBACK_TIME_ZONES),
    ]),
  ).sort();
})();

function roundCoordinate(value: number) {
  return Math.round(value * 100) / 100;
}

function describeWeatherCode(code: number) {
  if (code === 0) return "Clear";
  if (code === 1) return "Mainly clear";
  if (code === 2) return "Partly cloudy";
  if (code === 3) return "Overcast";
  if (code === 45 || code === 48) return "Fog";
  if ([51, 53, 55, 56, 57].includes(code)) return "Drizzle";
  if ([61, 63, 65, 66, 67].includes(code)) return "Rain";
  if ([71, 73, 75, 77, 85, 86].includes(code)) return "Snow";
  if ([80, 81, 82].includes(code)) return "Rain showers";
  if ([95, 96, 99].includes(code)) return "Thunderstorm";
  return "Conditions unavailable";
}

function isValidTimeZone(value: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

function displayCountry(country: string, countryCode?: string) {
  const shortNames: Record<string, string> = {
    AE: "UAE",
    GB: "UK",
    US: "USA",
  };
  return (countryCode && shortNames[countryCode.toUpperCase()]) || country;
}

function getTimeZoneOffset(timeZone: string, date: Date) {
  try {
    const offset = new Intl.DateTimeFormat("en", {
      timeZone,
      timeZoneName: "shortOffset",
    })
      .formatToParts(date)
      .find((part) => part.type === "timeZoneName")?.value;
    return offset?.replace(/^GMT([+-])0(\d)/, "GMT$1$2").replace(/:00$/, "") ?? timeZone;
  } catch {
    return timeZone;
  }
}

function readableLocationError(error: GeolocationPositionError) {
  if (error.code === error.PERMISSION_DENIED) {
    return "Location permission was denied. Set your location manually to see local weather.";
  }
  if (error.code === error.POSITION_UNAVAILABLE) {
    return "Your location is unavailable. You can set a city and timezone manually.";
  }
  return "Location detection timed out. Try again or set your location manually.";
}

export function MemberLocationWeather({ className }: { className?: string }) {
  const [location, setLocation] = useState<MemberLocation | null>(null);
  const [timeZone, setTimeZone] = useState(DEFAULT_TIME_ZONE);
  const [clock, setClock] = useState(() => new Date());
  const [weather, setWeather] = useState<WeatherReading | null>(null);
  const [weatherError, setWeatherError] = useState("");
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherRefreshToken, setWeatherRefreshToken] = useState(0);
  const [locationError, setLocationError] = useState("");
  const [locationLoading, setLocationLoading] = useState(true);
  const [manualOpen, setManualOpen] = useState(false);
  const [cityInput, setCityInput] = useState("");
  const [countryInput, setCountryInput] = useState("");
  const [manualTimeZone, setManualTimeZone] = useState(DEFAULT_TIME_ZONE);
  const [manualError, setManualError] = useState("");
  const [manualLoading, setManualLoading] = useState(false);
  const [isOnline, setIsOnline] = useState(
    () => typeof navigator === "undefined" || navigator.onLine,
  );

  const requestLocation = useCallback(() => {
    setLocationLoading(true);
    setLocationError("");
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setLocationLoading(false);
      setLocationError("Location detection is not supported by this browser.");
      return;
    }

    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocation({
          latitude: roundCoordinate(coords.latitude),
          longitude: roundCoordinate(coords.longitude),
          city: "",
          country: "",
          manual: false,
        });
        setTimeZone(DEFAULT_TIME_ZONE);
        setLocationLoading(false);
        setManualOpen(false);
      },
      (error) => {
        setLocationLoading(false);
        setLocationError(readableLocationError(error));
      },
      { enableHighAccuracy: false, maximumAge: 15 * 60 * 1000, timeout: 12_000 },
    );
  }, []);

  useEffect(() => {
    requestLocation();
  }, [requestLocation]);

  useEffect(() => {
    const timer = window.setInterval(() => setClock(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const updateOnlineState = () => setIsOnline(navigator.onLine);
    window.addEventListener("online", updateOnlineState);
    window.addEventListener("offline", updateOnlineState);
    return () => {
      window.removeEventListener("online", updateOnlineState);
      window.removeEventListener("offline", updateOnlineState);
    };
  }, []);

  const latitude = location?.latitude;
  const longitude = location?.longitude;
  const isManualLocation = location?.manual ?? false;

  useEffect(() => {
    if (latitude === undefined || longitude === undefined) {
      setWeatherLoading(false);
      return;
    }

    let active = true;
    const controller = new AbortController();
    const updateWeather = async () => {
      if (!navigator.onLine) {
        if (active) {
          setWeatherError("Weather is unavailable while offline.");
          setWeatherLoading(false);
        }
        return;
      }

      setWeatherLoading(true);
      setWeatherError("");
      try {
        const query = new URLSearchParams({
          latitude: String(latitude),
          longitude: String(longitude),
          current: "temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code",
          timezone: "auto",
          wind_speed_unit: "kmh",
        });
        const response = await fetch(`https://api.open-meteo.com/v1/forecast?${query}`, {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(`Weather service returned ${response.status}.`);
        const data = (await response.json()) as WeatherResponse;
        const current = data.current;
        if (
          !current ||
          !Number.isFinite(current.temperature_2m) ||
          !Number.isFinite(current.relative_humidity_2m) ||
          !Number.isFinite(current.wind_speed_10m) ||
          !Number.isFinite(current.weather_code)
        ) {
          throw new Error("Weather service returned incomplete current conditions.");
        }

        if (active) {
          setWeather({
            temperature: current.temperature_2m!,
            humidity: current.relative_humidity_2m!,
            windSpeed: current.wind_speed_10m!,
            condition: describeWeatherCode(current.weather_code!),
          });
          if (!isManualLocation && data.timezone && isValidTimeZone(data.timezone)) {
            setTimeZone(data.timezone);
          }
        }
      } catch (error) {
        if (active && !(error instanceof DOMException && error.name === "AbortError")) {
          setWeatherError(
            error instanceof Error ? error.message : "Could not load current weather.",
          );
        }
      } finally {
        if (active) setWeatherLoading(false);
      }
    };

    void updateWeather();
    const interval = window.setInterval(() => void updateWeather(), WEATHER_REFRESH_MS);
    const refreshOnReturn = () => {
      if (document.visibilityState === "visible") void updateWeather();
    };
    document.addEventListener("visibilitychange", refreshOnReturn);
    window.addEventListener("online", updateWeather);
    return () => {
      active = false;
      controller.abort();
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshOnReturn);
      window.removeEventListener("online", updateWeather);
    };
  }, [isManualLocation, latitude, longitude, weatherRefreshToken]);

  useEffect(() => {
    if (latitude === undefined || longitude === undefined || isManualLocation) return;
    const controller = new AbortController();
    const query = new URLSearchParams({
      latitude: String(latitude),
      longitude: String(longitude),
      localityLanguage: "en",
    });
    void fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?${query}`, {
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok) throw new Error(`Location service returned ${response.status}.`);
        return response.json();
      })
      .then(
        (result: {
          city?: string;
          locality?: string;
          countryName?: string;
          countryCode?: string;
        }) => {
          setLocationError("");
          setLocation((current) =>
            current && !current.manual
              ? {
                  ...current,
                  city: result.city || result.locality || "",
                  country: displayCountry(result.countryName || "", result.countryCode),
                }
              : current,
          );
        },
      )
      .catch(() => {
        if (!controller.signal.aborted) {
          setLocationError(
            "City and country details are unavailable; weather and local time may still work.",
          );
        }
      });
    return () => controller.abort();
  }, [isManualLocation, latitude, longitude]);

  const formattedDate = useMemo(
    () =>
      new Intl.DateTimeFormat("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone,
      }).format(clock),
    [clock, timeZone],
  );
  const formattedTime = useMemo(
    () =>
      new Intl.DateTimeFormat("en-US", {
        hour: "numeric",
        minute: "2-digit",
        second: "2-digit",
        timeZone,
      }).format(clock),
    [clock, timeZone],
  );

  const submitManualLocation = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setManualError("");
    setManualLoading(true);
    try {
      const query = new URLSearchParams({
        name: cityInput.trim(),
        count: "10",
        language: "en",
        format: "json",
      });
      const response = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${query}`);
      if (!response.ok) throw new Error(`Location search returned ${response.status}.`);
      const results = (await response.json()) as { results?: GeocodingResult[] };
      const countryQuery = countryInput.trim().toLocaleLowerCase();
      const candidates = results.results?.filter(
        (result) =>
          Number.isFinite(result.latitude) &&
          Number.isFinite(result.longitude) &&
          typeof result.country === "string" &&
          typeof result.name === "string",
      );
      const match = candidates?.find(
        (result) =>
          !countryQuery ||
          result.country.toLocaleLowerCase() === countryQuery ||
          result.country.toLocaleLowerCase().includes(countryQuery) ||
          result.country_code?.toLocaleLowerCase() === countryQuery,
      );
      if (!match) {
        throw new Error("No matching city was found. Check the city and country and try again.");
      }
      if (!isValidTimeZone(manualTimeZone)) {
        throw new Error("Choose a valid timezone.");
      }

      setLocation({
        latitude: roundCoordinate(match.latitude),
        longitude: roundCoordinate(match.longitude),
        city: match.name,
        country: displayCountry(match.country, match.country_code),
        manual: true,
      });
      setTimeZone(manualTimeZone);
      setLocationError("");
      setWeatherError("");
      setManualOpen(false);
    } catch (error) {
      setManualError(error instanceof Error ? error.message : "Could not set this location.");
    } finally {
      setManualLoading(false);
    }
  };

  const locationLabel = location
    ? [location.city, location.country].filter(Boolean).join(", ") || "Nearby location"
    : "Location unavailable";
  const temperatureLabel = weather
    ? `${Math.round(weather.temperature)}°C`
    : weatherLoading
      ? "Loading…"
      : "Weather unavailable";
  const timeZoneOffset = getTimeZoneOffset(timeZone, clock);

  return (
    <>
      <section
        aria-label="Your local time and weather"
        className={cn(
          "grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-x-3 gap-y-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-navy-foreground xl:ml-auto xl:flex xl:w-[464px] xl:gap-0 xl:rounded-none xl:border-0 xl:bg-transparent xl:p-0",
          className,
        )}
      >
        <div className="col-start-1 row-start-1 flex min-w-0 items-center gap-2 xl:w-[108px] xl:shrink-0">
          <Clock3 className="size-4 shrink-0 text-amber-400" aria-hidden="true" />
          <div className="min-w-0">
            <time
              className="block truncate text-[11px] font-semibold tabular-nums"
              dateTime={clock.toISOString()}
            >
              {formattedTime}
            </time>
            <span className="block truncate text-[9px] text-navy-foreground/70">
              {formattedDate}
            </span>
          </div>
        </div>
        <span className="hidden h-8 w-px shrink-0 bg-white/20 xl:mx-1.5 xl:block" />
        <div className="col-start-2 row-start-1 flex min-w-0 items-center gap-2 xl:w-[110px] xl:shrink-0">
          <MapPin className="size-4 shrink-0 text-navy-foreground/85" aria-hidden="true" />
          <div className="min-w-0" title={`${locationLabel} · ${timeZone} (${timeZoneOffset})`}>
            <p className="truncate text-[10px] font-medium">{locationLabel}</p>
            <p className="truncate text-[9px] text-navy-foreground/70">
              {timeZone} ({timeZoneOffset})
            </p>
          </div>
        </div>
        <span className="hidden h-8 w-px shrink-0 bg-white/20 xl:mx-1.5 xl:block" />
        <div
          className="col-start-1 row-start-2 flex min-w-0 items-center gap-2 xl:w-[128px] xl:shrink-0"
          aria-live="polite"
          aria-label="Current weather"
        >
          {weatherLoading && !weather ? (
            <LoaderCircle
              className="size-4 shrink-0 animate-spin text-amber-300"
              aria-hidden="true"
            />
          ) : (
            <CloudSun className="size-4 shrink-0 text-amber-300" aria-hidden="true" />
          )}
          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-1">
              <span className="truncate text-xs font-semibold">{temperatureLabel}</span>
              {weatherError && location && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-5 shrink-0 text-navy-foreground hover:bg-white/10 hover:text-white"
                  aria-label="Retry weather refresh"
                  title={weatherError}
                  onClick={() => setWeatherRefreshToken((current) => current + 1)}
                >
                  <RefreshCw />
                </Button>
              )}
            </div>
            {weather ? (
              <>
                <p className="truncate text-[9px] text-navy-foreground/80">{weather.condition}</p>
                <p className="flex items-center gap-2 text-[9px] text-navy-foreground/65">
                  <span className="inline-flex items-center gap-0.5">
                    <Droplets className="size-2.5" aria-hidden="true" />
                    {weather.humidity}% RH
                  </span>
                  <span className="inline-flex items-center gap-0.5">
                    <Wind className="size-2.5" aria-hidden="true" />
                    {Math.round(weather.windSpeed)} km/h
                  </span>
                </p>
              </>
            ) : (
              (weatherError || !isOnline) && (
                <p
                  className="truncate text-[9px] text-navy-foreground/70"
                  title={weatherError || "Offline"}
                >
                  {weatherError || "Offline"}
                </p>
              )
            )}
          </div>
        </div>
        <span className="hidden h-8 w-px shrink-0 bg-white/20 xl:mx-1.5 xl:block" />
        <div className="col-start-2 row-start-2 flex justify-end xl:shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 rounded-full border-white/30 bg-white/5 px-2.5 text-[9px] text-navy-foreground hover:bg-white/10 hover:text-white"
            title={locationError || "Set your city and timezone"}
            aria-label="Set your location and timezone"
            onClick={() => {
              setManualError("");
              setManualOpen(true);
            }}
          >
            Set Location
          </Button>
        </div>
      </section>

      <Dialog open={manualOpen} onOpenChange={setManualOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Set your location</DialogTitle>
            <DialogDescription>
              Use a city and timezone instead of device location. This app does not save your
              location.
            </DialogDescription>
          </DialogHeader>
          {locationError && (
            <p className="text-sm text-amber-700 dark:text-amber-300" role="status">
              {locationError}
            </p>
          )}
          <form onSubmit={submitManualLocation} className="space-y-4">
            <label className="block space-y-1.5 text-sm font-medium">
              <span>City or town</span>
              <input
                required
                value={cityInput}
                onChange={(event) => setCityInput(event.target.value)}
                autoComplete="address-level2"
                placeholder="e.g. Dubai"
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
            </label>
            <label className="block space-y-1.5 text-sm font-medium">
              <span>Country</span>
              <input
                required
                value={countryInput}
                onChange={(event) => setCountryInput(event.target.value)}
                autoComplete="country-name"
                placeholder="e.g. United Arab Emirates"
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
            </label>
            <label className="block space-y-1.5 text-sm font-medium">
              <span>Timezone</span>
              <Select value={manualTimeZone} onValueChange={setManualTimeZone}>
                <SelectTrigger aria-label="Timezone">
                  <SelectValue placeholder="Choose a timezone" />
                </SelectTrigger>
                <SelectContent>
                  {TIME_ZONES.map((zone) => (
                    <SelectItem key={zone} value={zone}>
                      {zone.replaceAll("_", " ")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
            {manualError && (
              <p className="text-sm text-destructive" role="alert">
                {manualError}
              </p>
            )}
            <div className="flex flex-col-reverse justify-between gap-2 sm:flex-row sm:items-center">
              <Button
                type="button"
                variant="outline"
                disabled={locationLoading}
                onClick={requestLocation}
              >
                {locationLoading && <LoaderCircle className="animate-spin" />}
                Use device location
              </Button>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setManualOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={manualLoading}>
                  {manualLoading && <LoaderCircle className="animate-spin" />}
                  Use this location
                </Button>
              </div>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
