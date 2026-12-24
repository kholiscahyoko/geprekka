import { useMemo, useState } from 'react';
import { ArrowDownUp, DoorOpen, Footprints, MoveUpRight } from 'lucide-react';
import { KRL_LINES, STATION_CAR_GUIDES } from '../data/krlData';
import { CarAlignmentItem, TrainFormation } from '../types/krl';
import { LineMarker } from './GeprekMeter';

interface CarPositionGuideProps {
  initialStationId?: string;
}

const FORMATIONS: TrainFormation[] = [8, 10, 12];

export function CarPositionGuide({ initialStationId }: CarPositionGuideProps) {
  const defaultIdx = useMemo(() => {
    if (!initialStationId) return 0;
    const found = STATION_CAR_GUIDES.findIndex((g) => g.stationId === initialStationId);
    return found >= 0 ? found : 0;
  }, [initialStationId]);

  const [guideIndex, setGuideIndex] = useState<number>(defaultIdx);
  const [formation, setFormation] = useState<TrainFormation>(12);
  const [selectedCar, setSelectedCar] = useState<number>(3);

  const guide = STATION_CAR_GUIDES[guideIndex] ?? STATION_CAR_GUIDES[0];

  // Map normalized facility positions (0..1) onto concrete car numbers (1..formation)
  const carDetails = useMemo(() => {
    const cars = Array.from({ length: formation }, (_, idx) => {
      const carNum = idx + 1;
      const isWomenOnly = carNum === 1 || carNum === formation;
      const posRatio = idx / (formation - 1);
      const isOptimal =
        posRatio >= guide.optimalCarsRatio[0] - 0.05 &&
        posRatio <= guide.optimalCarsRatio[1] + 0.05;
      const isCrowded =
        posRatio >= guide.avoidCarsRatio[0] - 0.04 &&
        posRatio <= guide.avoidCarsRatio[1] + 0.04;

      const matchedFacilities: CarAlignmentItem[] = guide.facilities.filter((f) => {
        const mappedCar = Math.max(1, Math.min(formation, Math.round(f.relativePosition * (formation - 1)) + 1));
        return mappedCar === carNum;
      });

      return {
        carNum,
        isWomenOnly,
        isOptimal,
        isCrowded,
        facilities: matchedFacilities,
      };
    });
    return cars;
  }, [formation, guide]);

  const activeCar =
    carDetails.find((c) => c.carNum === selectedCar) ?? carDetails[Math.min(2, carDetails.length - 1)];

  const facilityIcon = (type: CarAlignmentItem['type']) => {
    if (type === 'escalator' || type === 'transfer') return <MoveUpRight className="h-3.5 w-3.5" />;
    if (type === 'elevator') return <ArrowDownUp className="h-3.5 w-3.5" />;
    if (type === 'gate') return <DoorOpen className="h-3.5 w-3.5" />;
    return <Footprints className="h-3.5 w-3.5" />;
  };

  return (
    <div className="space-y-6">
      {/* Header & Station Picker */}
      <section className="rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6 dark:border-neutral-800 dark:bg-[#15181E]">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-neutral-950 sm:text-2xl dark:text-white">
              Naik di Gerbong Mana?
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-neutral-600 dark:text-neutral-400">
              Posisi gerbong terbaik agar pintu langsung terbuka tepat di depan eskalator, tangga transit, atau gate keluar stasiun tujuan.
            </p>
          </div>

          {/* SF 8 / 10 / 12 Toggle */}
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
              Rangkaian:
            </span>
            <div className="flex items-center gap-0.5 rounded-lg bg-neutral-100 p-1 dark:bg-[#0D0F12]">
              {FORMATIONS.map((sf) => (
                <button
                  key={sf}
                  type="button"
                  onClick={() => {
                    setFormation(sf);
                    if (selectedCar > sf) setSelectedCar(sf);
                  }}
                  className={`min-h-[34px] rounded-md px-3 py-1 font-mono text-xs font-semibold whitespace-nowrap transition-colors ${
                    formation === sf
                      ? 'bg-white text-neutral-950 shadow-xs dark:bg-[#1E222A] dark:text-white'
                      : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400'
                  }`}
                >
                  SF {sf}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Station & Direction Selector Buttons */}
        <div className="mt-5 flex flex-wrap gap-2">
          {STATION_CAR_GUIDES.map((item, idx) => {
            const active = idx === guideIndex;
            return (
              <button
                key={`${item.stationId}-${item.lineId}-${idx}`}
                type="button"
                onClick={() => {
                  setGuideIndex(idx);
                  const bestCar = Math.max(
                    1,
                    Math.min(
                      formation,
                      Math.round(
                        ((item.optimalCarsRatio[0] + item.optimalCarsRatio[1]) / 2) *
                          (formation - 1)
                      ) + 1
                    )
                  );
                  setSelectedCar(bestCar);
                }}
                className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? 'border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-950'
                    : 'border-neutral-200 bg-neutral-50 text-neutral-800 hover:border-neutral-400 dark:border-neutral-800 dark:bg-[#0D0F12] dark:text-neutral-200'
                }`}
              >
                <LineMarker lineId={item.lineId} size="sm" />
                <span>{item.stationName}</span>
                <span className="opacity-70">({KRL_LINES[item.lineId].shortName})</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Interactive Train Consist Schematic */}
      <section className="rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6 dark:border-neutral-800 dark:bg-[#15181E]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-100 pb-4 dark:border-neutral-800">
          <div>
            <div className="flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
              <LineMarker lineId={guide.lineId} showName />
              <span aria-hidden="true">·</span>
              <span className="font-mono font-medium text-neutral-800 dark:text-neutral-200">
                {guide.platformInfo}
              </span>
            </div>
            <h2 className="mt-1 text-lg font-bold text-neutral-950 dark:text-white">
              {guide.stationName} — {guide.directionLabel}
            </h2>
          </div>
          <div className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
            ← Arah Depan Kereta (Masinis)
          </div>
        </div>

        {/* Train Visual Strip */}
        <div className="mt-6 overflow-x-auto pb-3">
          <div className="min-w-[680px]">
            <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${formation}, minmax(0, 1fr))` }}>
              {carDetails.map((car) => {
                const isSelected = activeCar.carNum === car.carNum;
                const hasFacility = car.facilities.length > 0;
                return (
                  <button
                    key={car.carNum}
                    type="button"
                    onClick={() => setSelectedCar(car.carNum)}
                    className={`group relative flex flex-col items-center rounded-xl border p-2.5 text-center transition-all ${
                      isSelected
                        ? 'border-[#D92B2B] bg-red-50/70 ring-1 ring-[#D92B2B] dark:bg-red-950/30'
                        : car.isOptimal
                          ? 'border-emerald-300 bg-emerald-50/60 hover:border-emerald-500 dark:border-emerald-800/70 dark:bg-emerald-950/20'
                          : 'border-neutral-200 bg-neutral-50 hover:border-neutral-400 dark:border-neutral-800 dark:bg-[#0D0F12]'
                    }`}
                  >
                    {/* Train car roofline visual */}
                    <div
                      className={`h-1.5 w-full rounded-xs ${
                        car.isWomenOnly
                          ? 'bg-pink-500'
                          : car.isOptimal
                            ? 'bg-emerald-600'
                            : car.isCrowded
                              ? 'bg-amber-500'
                              : 'bg-neutral-300 dark:bg-neutral-700'
                      }`}
                    />
                    <span className="mt-2 font-mono text-sm font-bold text-neutral-950 dark:text-white">
                      G{car.carNum}
                    </span>
                    <span className="mt-0.5 text-[10px] font-medium text-neutral-500 dark:text-neutral-400">
                      {car.isWomenOnly
                        ? 'KKW'
                        : car.isOptimal
                          ? 'Cepat'
                          : car.isCrowded
                            ? 'Padat'
                            : 'Umum'}
                    </span>

                    {/* Facility alignment dot/marker below car */}
                    <div className="mt-2 flex h-5 items-center justify-center">
                      {hasFacility ? (
                        <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-neutral-900 text-white dark:bg-white dark:text-neutral-950">
                          {facilityIcon(car.facilities[0].type)}
                        </span>
                      ) : (
                        <span className="h-1 w-4 rounded-full bg-neutral-200 dark:bg-neutral-800" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Platform Track Line + Facility Labels */}
            <div className="mt-4 grid gap-1.5 border-t border-neutral-200 pt-3 dark:border-neutral-800" style={{ gridTemplateColumns: `repeat(${formation}, minmax(0, 1fr))` }}>
              {carDetails.map((car) => (
                <div key={`fac-${car.carNum}`} className="px-0.5 text-center">
                  {car.facilities.map((fac, fIdx) => (
                    <div
                      key={fIdx}
                      className="text-[11px] font-semibold leading-tight text-neutral-800 dark:text-neutral-200"
                    >
                      {fac.label}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Legend (clean unboxed text) */}
        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-neutral-100 pt-4 text-xs text-neutral-600 dark:border-neutral-800 dark:text-neutral-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-emerald-600" />
            Gerbong optimal keluar/transit
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-pink-500" />
            Kereta Khusus Wanita (KKW)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-amber-500" />
            Zona paling padat di jam sibuk
          </span>
        </div>
      </section>

      {/* Selected Car Breakdown + Station Strategy */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6 dark:border-neutral-800 dark:bg-[#15181E] lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-neutral-950 dark:text-white">
              Detail Gerbong {activeCar.carNum} (SF {formation})
            </h3>
            <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">
              {activeCar.isWomenOnly
                ? 'Kereta Khusus Wanita'
                : activeCar.isOptimal
                  ? 'Rekomendasi Utama'
                  : activeCar.isCrowded
                    ? 'Cenderung Padat'
                    : 'Gerbong Umum'}
            </span>
          </div>

          {activeCar.facilities.length > 0 ? (
            <div className="mt-4 space-y-3">
              {activeCar.facilities.map((fac, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-3 border-t border-neutral-100 pt-3 first:border-t-0 first:pt-0 dark:border-neutral-800"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-neutral-100 text-neutral-900 dark:bg-neutral-800 dark:text-neutral-100">
                    {facilityIcon(fac.type)}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-neutral-900 dark:text-neutral-100">
                        {fac.label}
                      </span>
                      {fac.targetLine && <LineMarker lineId={fac.targetLine} />}
                    </div>
                    <p className="mt-0.5 text-sm text-neutral-600 dark:text-neutral-400">
                      {fac.detail}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
              Gerbong {activeCar.carNum} tidak langsung berhadapan dengan tangga/eskalator di {guide.stationName}.
              Biasanya sedikit lebih lega untuk masuk saat jam sibuk; setelah turun, berjalan sekitar 1–2 gerbong ke arah fasilitas terdekat.
            </p>
          )}
        </section>

        <section className="rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6 dark:border-neutral-800 dark:bg-[#15181E] lg:col-span-5">
          <div className="text-xs font-semibold text-[#D92B2B]">
            Catatan Lapangan {guide.stationName}
          </div>
          <h3 className="mt-1.5 text-base font-bold text-neutral-950 dark:text-white">
            {guide.tipHeadline}
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
            {guide.tipBody}
          </p>
        </section>
      </div>
    </div>
  );
}
