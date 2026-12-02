import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BellRing,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Copy,
  Download,
  Flame,
  Gift,
  KeyRound,
  MailOpen,
  Palette,
  RotateCcw,
  RotateCw,
  Shuffle,
  Smartphone,
  Sparkles,
  Trash2,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  generateReadableCookieCode,
  getCookieCardByCode,
  listSavedCookieCodes,
  normalizeCookieCode,
  saveCookieCard,
} from '../services/cookieStorage';
import {
  BAKE_COLOR_DARK,
  BAKE_COLOR_GOLDEN,
  BAKE_COLOR_RAW,
  COOKIE_SHAPES,
  CREAM_COLORS,
  type CookieCraftState,
  type CookieShapeId,
  type CreamStyle,
  type DecorationToolTab,
  ICING_COLORS,
  type IcingBrushSize,
  type IcingMode,
  SUGAR_CHARMS,
  type StudioStep,
  type SugarCharmId,
  getBakeStageLabel,
  getBakedCookieHex,
} from '../types/cookie';
import {
  playCardExportChime,
  playCharmPlaceSound,
  playClayTap,
  playCreamPipeSound,
  playIcingPop,
  playOvenDingDong,
  playOvenEnterSound,
  playSprinkleShakeSound,
  playUndoSwoosh,
} from '../utils/audio';
import {
  DEFAULT_CHRISTMAS_MESSAGE,
  downloadChristmasCardPng,
} from '../utils/cardExporter';
import {
  CookieViewport3D,
  type CookieViewport3DHandle,
} from './CookieViewport3D';
import { ShapeIcon } from './ShapeIcon';

export interface CookieStudioUIProps {
  /** Reserved callback interface for Stage 2: Frosting & Icing Studio */
  onProceedToIcing?: (craftState: CookieCraftState) => void;
  /** Reserved callback interface for Stage 4: Christmas Card Studio */
  onProceedToCard?: (craftState: CookieCraftState) => void;
}

interface DeviceMotionEventWithPermission {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

export function CookieStudioUI({
  onProceedToIcing,
  onProceedToCard,
}: CookieStudioUIProps) {
  const [step, setStep] = useState<StudioStep>('gate');
  const [shape, setShape] = useState<CookieShapeId>('gingerbread');
  const [bakeLevel, setBakeLevel] = useState<number>(0);
  const [bakeCelebrateToken, setBakeCelebrateToken] = useState<number>(0);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);

  // Code Gate & Sealed Gift Box state
  const [codeInput, setCodeInput] = useState<string>('');
  const [activeCode, setActiveCode] = useState<string>('');
  const [gateError, setGateError] = useState<string | null>(null);
  const [isCheckingCode, setIsCheckingCode] = useState<boolean>(false);
  const [recentCodes, setRecentCodes] = useState<string[]>(() =>
    listSavedCookieCodes().slice(0, 4),
  );
  const [isSealingCard, setIsSealingCard] = useState<boolean>(false);
  const [isCodeSealed, setIsCodeSealed] = useState<boolean>(false);
  const [sealedAt, setSealedAt] = useState<string | null>(null);
  const [sealNotice, setSealNotice] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);

  // Stage 3: Icing, Piped Cream, Sugar Charms & Sprinkle decoration state
  const [icingMode, setIcingMode] = useState<IcingMode>('paint');
  const [toolTab, setToolTab] = useState<DecorationToolTab>('icing');
  const [icingColor, setIcingColor] = useState<string>(ICING_COLORS[0].hex);
  const [icingBrushSize, setIcingBrushSize] = useState<IcingBrushSize>('fine');
  const [creamColor, setCreamColor] = useState<string>(CREAM_COLORS[0].hex);
  const [creamStyle, setCreamStyle] = useState<CreamStyle>('scallop');
  const [selectedCharm, setSelectedCharm] = useState<SugarCharmId>('snowflake');
  const [icingStrokeCount, setIcingStrokeCount] = useState<number>(0);
  const [shakeSprinkleEnabled, setShakeSprinkleEnabled] =
    useState<boolean>(false);
  const [shakeStatusMsg, setShakeStatusMsg] = useState<string | null>(null);

  // Stage 4: Christmas greeting card state
  const [cardTo, setCardTo] = useState<string>('');
  const [cardMessage, setCardMessage] = useState<string>(
    DEFAULT_CHRISTMAS_MESSAGE,
  );
  const [cardFrom, setCardFrom] = useState<string>('');
  const [isExportingCard, setIsExportingCard] = useState<boolean>(false);
  const [exportSuccessMsg, setExportSuccessMsg] = useState<string | null>(null);

  // Mobile DeviceMotion state
  const [motionSupported, setMotionSupported] = useState<boolean>(false);
  const [motionPermissionNeeded, setMotionPermissionNeeded] =
    useState<boolean>(false);
  const [motionActive, setMotionActive] = useState<boolean>(false);
  const [shakeTriggered, setShakeTriggered] = useState<boolean>(false);

  const viewportRef = useRef<CookieViewport3DHandle | null>(null);
  const lastShakeAtRef = useRef<number>(0);
  const prevAccelRef = useRef<{ x: number; y: number; z: number } | null>(null);
  const lastSprinkleShakeAtRef = useRef<number>(0);
  const prevSprinkleAccelRef = useRef<{
    x: number;
    y: number;
    z: number;
  } | null>(null);

  const selectedShapeMeta =
    COOKIE_SHAPES.find((item) => item.id === shape) ?? COOKIE_SHAPES[0];
  const bakedColorHex = getBakedCookieHex(bakeLevel);
  const bakeStageLabel = getBakeStageLabel(bakeLevel);

  useEffect(() => {
    if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) {
      setMotionSupported(false);
      return;
    }
    setMotionSupported(true);
    const dme =
      window.DeviceMotionEvent as unknown as DeviceMotionEventWithPermission;
    if (typeof dme.requestPermission === 'function') {
      setMotionPermissionNeeded(true);
    } else {
      setMotionActive(true);
    }
  }, []);

  const handleSelectShape = (nextShape: CookieShapeId) => {
    setShape(nextShape);
    if (soundEnabled) {
      playClayTap();
    }
  };

  const handleEnterOven = () => {
    if (soundEnabled) {
      playOvenEnterSound();
    }
    setShakeTriggered(false);
    if (bakeLevel === 0) {
      setBakeLevel(50);
    }
    setStep('bake');
  };

  const handleFinishBaking = useCallback(
    (fromShake = false) => {
      if (soundEnabled) {
        playOvenDingDong();
      }
      setShakeTriggered(fromShake);
      setBakeCelebrateToken((prev) => prev + 1);
      setStep('baked_ready');
    },
    [soundEnabled],
  );

  useEffect(() => {
    if (step !== 'bake' || !motionSupported || !motionActive) return;

    const onDeviceMotion = (event: DeviceMotionEvent) => {
      const accel = event.accelerationIncludingGravity ?? event.acceleration;
      if (!accel) return;

      const x = accel.x ?? 0;
      const y = accel.y ?? 0;
      const z = accel.z ?? 0;

      if (prevAccelRef.current) {
        const dx = Math.abs(x - prevAccelRef.current.x);
        const dy = Math.abs(y - prevAccelRef.current.y);
        const dz = Math.abs(z - prevAccelRef.current.z);
        const deltaMag = Math.sqrt(dx * dx + dy * dy + dz * dz);

        const now = Date.now();
        if (deltaMag > 18 && now - lastShakeAtRef.current > 1200) {
          lastShakeAtRef.current = now;
          handleFinishBaking(true);
        }
      }

      prevAccelRef.current = { x, y, z };
    };

    window.addEventListener('devicemotion', onDeviceMotion);
    return () => {
      window.removeEventListener('devicemotion', onDeviceMotion);
      prevAccelRef.current = null;
    };
  }, [step, motionSupported, motionActive, handleFinishBaking]);

  const handleRequestMotionPermission = async () => {
    try {
      const dme =
        window.DeviceMotionEvent as unknown as DeviceMotionEventWithPermission;
      if (typeof dme.requestPermission === 'function') {
        const result = await dme.requestPermission();
        if (result === 'granted') {
          setMotionPermissionNeeded(false);
          setMotionActive(true);
        }
      }
    } catch {
      // Permission declined or unsupported
    }
  };

  const handleSprinkleCookie = useCallback(() => {
    viewportRef.current?.sprinkleCookie();
    if (soundEnabled) {
      playSprinkleShakeSound();
    }
  }, [soundEnabled]);

  // Shake-to-Sprinkle listener in Step 3 with 400ms cooldown
  useEffect(() => {
    if (step !== 'icing' || !shakeSprinkleEnabled) return;

    const onSprinkleMotion = (event: DeviceMotionEvent) => {
      const accel = event.accelerationIncludingGravity ?? event.acceleration;
      if (!accel) return;

      const x = accel.x ?? 0;
      const y = accel.y ?? 0;
      const z = accel.z ?? 0;

      if (prevSprinkleAccelRef.current) {
        const dx = Math.abs(x - prevSprinkleAccelRef.current.x);
        const dy = Math.abs(y - prevSprinkleAccelRef.current.y);
        const dz = Math.abs(z - prevSprinkleAccelRef.current.z);
        const deltaMag = Math.sqrt(dx * dx + dy * dy + dz * dz);

        const now = Date.now();
        if (deltaMag > 16 && now - lastSprinkleShakeAtRef.current >= 400) {
          lastSprinkleShakeAtRef.current = now;
          handleSprinkleCookie();
        }
      }

      prevSprinkleAccelRef.current = { x, y, z };
    };

    window.addEventListener('devicemotion', onSprinkleMotion);
    return () => {
      window.removeEventListener('devicemotion', onSprinkleMotion);
      prevSprinkleAccelRef.current = null;
    };
  }, [step, shakeSprinkleEnabled, handleSprinkleCookie]);

  const handleToggleShakeSprinkle = async () => {
    if (shakeSprinkleEnabled) {
      setShakeSprinkleEnabled(false);
      setShakeStatusMsg(null);
      return;
    }

    if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) {
      setShakeStatusMsg('此裝置不支援動態感應，請使用「撒上聖誕糖珠」按鈕');
      return;
    }

    try {
      const dme =
        window.DeviceMotionEvent as unknown as DeviceMotionEventWithPermission;
      if (typeof dme.requestPermission === 'function') {
        const result = await dme.requestPermission();
        if (result !== 'granted') {
          setShakeStatusMsg('未取得體感權限，請改用按鈕撒上糖珠');
          return;
        }
        setMotionPermissionNeeded(false);
        setMotionActive(true);
      }

      setShakeStatusMsg(null);
      setShakeSprinkleEnabled(true);
      if (soundEnabled) {
        playClayTap();
      }
    } catch {
      setShakeStatusMsg('動態感應權限請求失敗，請改用按鈕撒上糖珠');
    }
  };

  const handleProceedToIcing = () => {
    if (soundEnabled) {
      playClayTap();
    }
    const craftState: CookieCraftState = {
      shape,
      bakeLevel,
      bakedColorHex,
      decorationCount: icingStrokeCount,
    };
    onProceedToIcing?.(craftState);
    setIcingMode('paint');
    setStep('icing');
  };

  const handleProceedToCard = () => {
    if (soundEnabled) {
      playClayTap();
    }
    const craftState: CookieCraftState = {
      shape,
      bakeLevel,
      bakedColorHex,
      decorationCount: icingStrokeCount,
    };
    onProceedToCard?.(craftState);
    setShakeSprinkleEnabled(false);
    setExportSuccessMsg(null);
    setSealNotice(null);
    setStep('card');
  };

  const resetCraftSession = (keepActiveCode: boolean) => {
    viewportRef.current?.clearIcing();
    setIcingStrokeCount(0);
    setShakeSprinkleEnabled(false);
    setShakeStatusMsg(null);
    setIcingMode('paint');
    setToolTab('icing');
    setCreamColor(CREAM_COLORS[0].hex);
    setCreamStyle('scallop');
    setSelectedCharm('snowflake');
    setShape('gingerbread');
    setBakeLevel(0);
    setShakeTriggered(false);
    setCardTo('');
    setCardMessage(DEFAULT_CHRISTMAS_MESSAGE);
    setCardFrom('');
    setIsExportingCard(false);
    setExportSuccessMsg(null);
    setIsSealingCard(false);
    setIsCodeSealed(false);
    setSealedAt(null);
    setSealNotice(null);
    setCopiedCode(false);
    setDockCollapsed(false);
    if (!keepActiveCode) {
      setActiveCode('');
    }
  };

  const handleGenerateRandomCode = () => {
    const nextCode = generateReadableCookieCode();
    setCodeInput(nextCode);
    setGateError(null);
    if (soundEnabled) {
      playClayTap();
    }
  };

  const handleEnterWithCode = async (overrideCode?: string) => {
    if (isCheckingCode) return;
    const normalized = normalizeCookieCode(overrideCode ?? codeInput);
    if (!normalized) {
      setGateError('請輸入專屬聖誕代碼，或點擊「產生隨機代碼」');
      return;
    }

    setCodeInput(normalized);
    setGateError(null);
    setIsCheckingCode(true);

    try {
      const existing = await getCookieCardByCode(normalized);
      if (existing) {
        setActiveCode(existing.code);
        setShape(existing.shape);
        setBakeLevel(existing.bakeProgress);
        setCardTo(existing.to);
        setCardFrom(existing.from);
        setCardMessage(existing.message);
        setSealedAt(existing.createdAt);
        setIsCodeSealed(true);
        setSealNotice(null);
        setExportSuccessMsg(null);
        setCopiedCode(false);
        setDockCollapsed(false);
        setStep('unbox');
        await viewportRef.current?.restoreSavedTextures(
          existing.colorTextureDataUrl,
          existing.bumpTextureDataUrl,
          existing.roughnessTextureDataUrl,
        );
        if (soundEnabled) {
          playOvenDingDong();
        }
      } else {
        resetCraftSession(false);
        setActiveCode(normalized);
        setStep('shape');
        if (soundEnabled) {
          playClayTap();
        }
      }
    } catch {
      setGateError('讀取專屬代碼時發生異常，請稍後再試');
    } finally {
      setIsCheckingCode(false);
    }
  };

  const handleSealCookieCard = async () => {
    if (isSealingCard) return;
    setIsSealingCard(true);
    setSealNotice(null);
    setExportSuccessMsg(null);

    try {
      const targetCode = activeCode || generateReadableCookieCode();
      const textures = viewportRef.current?.exportTexturesForStorage();
      if (!textures) {
        setSealNotice('暫時無法擷取 3D 餅乾紋理，請稍後再試');
        return;
      }

      const nowIso = new Date().toISOString();
      const finalTo = cardTo.trim() || '親愛的朋友';
      const finalFrom = cardFrom.trim() || '你的聖誕烘焙小精靈';
      const finalMessage = cardMessage.trim() || DEFAULT_CHRISTMAS_MESSAGE;

      await saveCookieCard({
        code: targetCode,
        shape,
        bakeProgress: bakeLevel,
        colorTextureDataUrl: textures.colorTextureDataUrl,
        bumpTextureDataUrl: textures.bumpTextureDataUrl,
        roughnessTextureDataUrl: textures.roughnessTextureDataUrl,
        to: finalTo,
        from: finalFrom,
        message: finalMessage,
        createdAt: nowIso,
      });

      setActiveCode(targetCode);
      setIsCodeSealed(true);
      setSealedAt(nowIso);
      setCopiedCode(false);
      setRecentCodes(listSavedCookieCodes().slice(0, 4));
      setSealNotice(
        `已封存進聖誕禮盒！把代碼「${targetCode}」分享給親友，輸入即可拆開專屬 3D 餅乾與賀卡。`,
      );
      if (soundEnabled) {
        playCardExportChime();
      }
    } catch (err) {
      setSealNotice(
        err instanceof Error ? err.message : '封存禮盒時發生錯誤，請再試一次',
      );
    } finally {
      setIsSealingCard(false);
    }
  };

  const handleCopyActiveCode = async () => {
    if (!activeCode || typeof navigator === 'undefined' || !navigator.clipboard) {
      return;
    }
    try {
      await navigator.clipboard.writeText(activeCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Clipboard blocked in current context
    }
  };

  const handleSwitchToUnboxPreview = () => {
    setExportSuccessMsg(null);
    setSealNotice(null);
    setDockCollapsed(false);
    setStep('unbox');
    if (soundEnabled) {
      playOvenDingDong();
    }
  };

  const handleReplyCookie = () => {
    const freshCode = generateReadableCookieCode();
    resetCraftSession(false);
    setActiveCode(freshCode);
    setCodeInput(freshCode);
    setStep('shape');
    if (soundEnabled) {
      playClayTap();
    }
  };

  const handleBackToGate = () => {
    setShakeSprinkleEnabled(false);
    setExportSuccessMsg(null);
    setSealNotice(null);
    setGateError(null);
    setDockCollapsed(false);
    setRecentCodes(listSavedCookieCodes().slice(0, 4));
    if (activeCode) {
      setCodeInput(activeCode);
    }
    setStep('gate');
    if (soundEnabled) {
      playClayTap();
    }
  };

  const handleDownloadCard = async () => {
    if (isExportingCard) return;
    setIsExportingCard(true);
    setExportSuccessMsg(null);
    try {
      const snapshot = viewportRef.current?.captureCookieSnapshot();
      if (!snapshot) {
        setExportSuccessMsg('暫時無法擷取 3D 餅乾畫面，請稍後再試');
        return;
      }
      await downloadChristmasCardPng({
        to: cardTo,
        message: cardMessage,
        from: cardFrom,
        snapshot,
      });
      if (soundEnabled) {
        playCardExportChime();
      }
      setExportSuccessMsg('已成功合成並下載聖誕紀念賀卡 PNG！');
    } catch {
      setExportSuccessMsg('賀卡匯出發生問題，請再試一次');
    } finally {
      setIsExportingCard(false);
    }
  };

  const handleSelectIcingColor = (hex: string) => {
    setIcingColor(hex);
    setIcingMode('paint');
    if (soundEnabled) {
      playIcingPop();
    }
  };

  const handleSelectCreamColor = (hex: string) => {
    setCreamColor(hex);
    setIcingMode('paint');
    if (soundEnabled) {
      playIcingPop();
    }
  };

  const handleAutoCreamBorder = () => {
    viewportRef.current?.autoCreamBorder();
    if (soundEnabled) {
      playCreamPipeSound();
    }
  };

  const handleScatterCharms = () => {
    viewportRef.current?.scatterSugarCharms();
    if (soundEnabled) {
      playCharmPlaceSound();
    }
  };

  const handleUndoIcing = () => {
    if (icingStrokeCount === 0) return;
    viewportRef.current?.undoIcing();
    if (soundEnabled) {
      playUndoSwoosh();
    }
  };

  const handleClearIcing = () => {
    if (icingStrokeCount === 0) return;
    viewportRef.current?.clearIcing();
    if (soundEnabled) {
      playUndoSwoosh();
    }
  };

  const handleResetStudio = () => {
    if (soundEnabled) {
      playClayTap();
    }
    resetCraftSession(true);
    setStep('shape');
  };

  const formattedSealedDate = sealedAt
    ? new Intl.DateTimeFormat('zh-TW', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(sealedAt))
    : '';

  return (
    <div className="relative h-screen w-full overflow-hidden bg-[#FDF8F2] text-[#4A2E1E]">
      {/* Dedicated Full-Viewport 3D Scene */}
      <div className="absolute inset-0">
        <CookieViewport3D
          ref={viewportRef}
          shape={shape}
          bakeLevel={bakeLevel}
          step={step}
          bakeCelebrateToken={bakeCelebrateToken}
          icingMode={icingMode}
          toolTab={toolTab}
          icingColor={icingColor}
          icingBrushSize={icingBrushSize}
          creamColor={creamColor}
          creamStyle={creamStyle}
          selectedCharm={selectedCharm}
          onStrokeCountChange={setIcingStrokeCount}
          onStrokeStart={() => {
            if (!soundEnabled) return;
            if (toolTab === 'cream') {
              playCreamPipeSound();
            } else {
              playIcingPop();
            }
          }}
          onCharmPlaced={() => {
            if (soundEnabled) {
              playCharmPlaceSound();
            }
          }}
        />
      </div>

      {/* Top Navigation Bar */}
      <header className="pointer-events-auto relative z-20 flex items-center justify-between gap-4 border-b border-[#8C583A]/15 bg-[#FDF8F2]/95 px-5 py-3.5 md:px-8">
        <div className="flex items-center gap-3 shrink-0">
          <span className="font-display text-lg font-bold tracking-tight text-[#2D5A4C] whitespace-nowrap md:text-xl">
            聖誕餅乾工坊
          </span>
          {step !== 'gate' && activeCode && (
            <span className="hidden text-xs font-semibold tracking-wider text-[#8C583A] whitespace-nowrap sm:inline">
              · 代碼 {activeCode}
            </span>
          )}
        </div>

        {/* Step Indicator (crafting) OR Unbox Title */}
        {step === 'unbox' ? (
          <div className="hidden items-center gap-2 text-sm font-bold text-[#C84B31] md:flex">
            <MailOpen className="h-4 w-4 text-[#2D5A4C]" />
            <span className="whitespace-nowrap">🎄 拆開聖誕禮盒（開箱檢視模式）</span>
          </div>
        ) : step !== 'gate' ? (
          <nav
            aria-label="烘焙步驟進度"
            className="hidden items-center gap-3 text-sm font-medium md:flex"
          >
            <span
              className={
                step === 'shape'
                  ? 'font-bold text-[#C84B31] whitespace-nowrap'
                  : 'text-[#8C583A]/75 whitespace-nowrap'
              }
            >
              01. 挑選造型
            </span>
            <span aria-hidden="true" className="text-[#8C583A]/40">
              /
            </span>
            <span
              className={
                step === 'bake' || step === 'baked_ready'
                  ? 'font-bold text-[#C84B31] whitespace-nowrap'
                  : 'text-[#8C583A]/75 whitespace-nowrap'
              }
            >
              02. 烤箱烘烤
            </span>
            <span aria-hidden="true" className="text-[#8C583A]/40">
              /
            </span>
            <span
              className={
                step === 'icing'
                  ? 'font-bold text-[#2D5A4C] whitespace-nowrap'
                  : 'text-[#8C583A]/60 whitespace-nowrap'
              }
            >
              03. 糖霜裝飾
            </span>
            <span aria-hidden="true" className="text-[#8C583A]/40">
              /
            </span>
            <span
              className={
                step === 'card'
                  ? 'font-bold text-[#C84B31] whitespace-nowrap'
                  : 'text-[#8C583A]/60 whitespace-nowrap'
              }
            >
              04. 聖誕賀卡
            </span>
          </nav>
        ) : (
          <span className="hidden text-xs font-medium text-[#8C583A] md:inline">
            專屬聖誕餅乾信箱入口
          </span>
        )}

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-[#8C583A]/20 bg-[#FFFBF6] text-[#8C583A] transition-colors hover:bg-[#F5ECE0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2D5A4C]"
            aria-label={soundEnabled ? '關閉音效' : '開啟音效'}
            title={soundEnabled ? '關閉音效' : '開啟音效'}
          >
            {soundEnabled ? (
              <Volume2 className="h-4 w-4" />
            ) : (
              <VolumeX className="h-4 w-4" />
            )}
          </button>

          {step !== 'gate' && (
            <button
              type="button"
              onClick={handleBackToGate}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-2xl border border-[#8C583A]/20 bg-[#FFFBF6] px-3.5 py-2 text-xs font-medium text-[#4A2E1E] transition-colors hover:bg-[#F5ECE0] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2D5A4C]"
            >
              <KeyRound className="h-3.5 w-3.5 text-[#2D5A4C]" />
              <span>信箱入口</span>
            </button>
          )}

          {step !== 'gate' && step !== 'unbox' && (
            <button
              type="button"
              onClick={handleResetStudio}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-2xl border border-[#8C583A]/20 bg-[#FFFBF6] px-3.5 py-2 text-xs font-medium text-[#4A2E1E] transition-colors hover:bg-[#F5ECE0] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2D5A4C]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>重新製作</span>
            </button>
          )}
        </div>
      </header>

      {/* Top Mode Switcher (Step 3) OR Subtle Rotation Helper (Other active steps) */}
      {step !== 'gate' && (
        <div className="pointer-events-none relative z-20 flex flex-wrap items-center justify-center gap-2 px-4 pt-3">
          {step === 'icing' ? (
            <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2">
              <div
                role="group"
                aria-label="糖霜畫布互動模式切換"
                className="flex items-center gap-1 rounded-2xl border border-[#8C583A]/20 bg-[#FFFBF6] p-1 shadow-[0_10px_24px_-8px_rgba(74,46,30,0.2)]"
              >
                <button
                  type="button"
                  onClick={() => setIcingMode('paint')}
                  aria-pressed={icingMode === 'paint'}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 md:text-sm ${
                    icingMode === 'paint'
                      ? 'bg-[#C84B31] text-[#FDF8F2] shadow-sm'
                      : 'text-[#4A2E1E] hover:bg-[#F5ECE0]'
                  }`}
                >
                  <span>🎨 糖霜繪圖模式（鎖定視角方便畫畫）</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIcingMode('orbit')}
                  aria-pressed={icingMode === 'orbit'}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 md:text-sm ${
                    icingMode === 'orbit'
                      ? 'bg-[#2D5A4C] text-[#FDF8F2] shadow-sm'
                      : 'text-[#4A2E1E] hover:bg-[#F5ECE0]'
                  }`}
                >
                  <span>🔄 360° 旋轉檢視模式</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => viewportRef.current?.resetWorkbenchCamera()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-2xl border border-[#8C583A]/20 bg-[#FFFBF6] px-3 py-1.5 text-xs font-medium text-[#8C583A] shadow-sm transition-colors hover:bg-[#F5ECE0] hover:text-[#4A2E1E] whitespace-nowrap shrink-0"
                title="回到微俯視工作台視角"
              >
                <Compass className="h-3.5 w-3.5 text-[#2D5A4C]" />
                <span>回正工作台視角</span>
              </button>
            </div>
          ) : (
            <p className="inline-flex items-center gap-1.5 rounded-2xl border border-[#8C583A]/10 bg-[#FFFBF6] px-3.5 py-1.5 text-xs font-medium text-[#8C583A] shadow-sm">
              <RotateCw className="h-3.5 w-3.5 text-[#2D5A4C]" />
              <span>
                {step === 'unbox'
                  ? '🎄 聖誕禮盒開箱中 · 左右拖曳可 360° 欣賞這塊立體餅乾'
                  : step === 'card'
                    ? '聖誕餐盤展示與雪花飄落中 · 可拖曳旋轉欣賞 3D 餅乾'
                    : '左右拖曳畫面可旋轉檢視 3D 餅乾'}
              </span>
            </p>
          )}
        </div>
      )}

      {/* STEP 0: Christmas Cookie Mailbox Code Gate */}
      {step === 'gate' && (
        <main className="pointer-events-none fixed inset-x-0 bottom-0 top-[68px] z-20 flex items-center justify-center overflow-y-auto p-4 md:p-6">
          <div className="pointer-events-auto w-full max-w-[520px] rounded-3xl border-2 border-[#8C583A]/20 bg-[#FFFBF6] p-6 shadow-[0_24px_60px_-15px_rgba(74,46,30,0.28)] md:p-8">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold tracking-wider text-[#C84B31]">
                  CHRISTMAS COOKIE MAILBOX
                </p>
                <h1 className="mt-1 font-display text-2xl font-bold text-[#2D5A4C] md:text-3xl">
                  聖誕餅乾信箱入口
                </h1>
                <p className="mt-1.5 text-sm leading-relaxed text-[#8C583A]">
                  輸入專屬聖誕代碼，開啟親友送來的 3D 手繪餅乾禮盒，或開始烘焙屬於你的聖誕祝福餅乾。
                </p>
              </div>
              <span
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#C84B31]/20 bg-[#FDF2EC] text-[#C84B31]"
                aria-hidden="true"
              >
                <MailOpen className="h-6 w-6" />
              </span>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleEnterWithCode();
              }}
              className="mt-5 space-y-3"
            >
              <div>
                <label
                  htmlFor="cookie-exclusive-code"
                  className="block text-xs font-bold text-[#4A2E1E]"
                >
                  專屬代碼（自動轉大寫並去除前後空白）
                </label>
                <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
                  <input
                    id="cookie-exclusive-code"
                    type="text"
                    value={codeInput}
                    onChange={(e) => {
                      setCodeInput(e.target.value.toUpperCase().trim());
                      if (gateError) setGateError(null);
                    }}
                    maxLength={20}
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="例如 SNOW-8421"
                    className="min-h-[46px] flex-1 rounded-2xl border-2 border-[#8C583A]/25 bg-white px-4 py-2 font-display text-base font-bold tracking-wider text-[#4A2E1E] placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:tracking-normal placeholder:text-[#8C583A]/45 focus:border-[#C84B31] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleGenerateRandomCode}
                    className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-[#2D5A4C]/30 bg-[#EEF5F2] px-4 py-2 text-xs font-bold text-[#2D5A4C] transition-colors hover:bg-[#DFECE7] whitespace-nowrap shrink-0 md:text-sm"
                  >
                    <Shuffle className="h-4 w-4" />
                    <span>產生隨機代碼</span>
                  </button>
                </div>
              </div>

              {gateError && (
                <p className="text-xs font-bold text-[#C84B31]">{gateError}</p>
              )}

              <button
                type="submit"
                disabled={isCheckingCode}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#C84B31] px-6 py-3 font-display text-base font-bold text-[#FDF8F2] shadow-[0_10px_24px_-6px_rgba(200,75,49,0.55)] transition-all duration-150 hover:bg-[#A93B24] active:translate-y-0.5 disabled:cursor-wait disabled:opacity-70"
              >
                <Gift className="h-4 w-4" />
                <span>
                  {isCheckingCode ? '正在查詢信箱...' : '開啟 / 開始製作'}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            {recentCodes.length > 0 && (
              <div className="mt-4 border-t border-[#8C583A]/15 pt-3.5">
                <p className="text-xs font-bold text-[#8C583A]">
                  本機已封存的禮盒代碼（點擊直接開箱）：
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {recentCodes.map((savedCode) => (
                    <button
                      key={savedCode}
                      type="button"
                      onClick={() => void handleEnterWithCode(savedCode)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#8C583A]/20 bg-[#FDF8F2] px-3 py-1.5 font-display text-xs font-bold tracking-wide text-[#2D5A4C] transition-colors hover:border-[#2D5A4C]/45 hover:bg-[#EEF5F2] whitespace-nowrap shrink-0"
                    >
                      <span>🎄 {savedCode}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-4 rounded-2xl border border-[#8C583A]/12 bg-[#FDF8F2] p-3.5 text-xs leading-relaxed text-[#8C583A]">
              <p className="font-bold text-[#4A2E1E]">快速測試與使用說明</p>
              <p className="mt-1">
                1. 輸入尚未使用的新代碼（或點「產生隨機代碼」），即可進入烘烤、糖霜與糖片製作流程，並在最後一步「封存進聖誕禮盒」。
              </p>
              <p className="mt-0.5">
                2. 再次輸入已封存的代碼，系統會直接開啟「🎄 拆開聖誕禮盒」模式，重現立體 3D 餅乾與手繪祝福信箋。
              </p>
            </div>
          </div>
        </main>
      )}

      {/* Bottom Interactive Dock (Active Crafting Steps + Unbox View) */}
      {step !== 'gate' && (
      <section
        aria-label={step === 'unbox' ? '聖誕禮盒開箱信箋' : '餅乾製作控制台'}
        className="pointer-events-none fixed inset-x-0 bottom-4 z-20 flex flex-col items-center px-4 md:bottom-6"
      >
        <button
          type="button"
          onClick={() => setDockCollapsed((c) => !c)}
          className="pointer-events-auto mb-2 inline-flex min-h-[36px] items-center gap-1.5 rounded-2xl border border-[#8C583A]/20 bg-[#FFFBF6] px-3.5 py-1 text-xs font-medium text-[#8C583A] shadow-sm transition-colors hover:bg-[#F5ECE0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2D5A4C]"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="h-3.5 w-3.5" />
              <span>{step === 'unbox' ? '展開禮盒信箋' : '展開工坊面板'}</span>
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" />
              <span>收合面板純欣賞</span>
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div className="pointer-events-auto w-full max-w-[760px] rounded-3xl border border-[#8C583A]/15 bg-[#FFFBF6] p-5 shadow-[0_18px_45px_-12px_rgba(74,46,30,0.22)] md:p-6">
            {/* STEP 1: Choose Cookie Shape */}
            {step === 'shape' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h1 className="font-display text-lg font-bold text-[#4A2E1E] md:text-xl">
                      步驟 1：選擇餅乾造型
                    </h1>
                    <p className="mt-0.5 text-xs text-[#8C583A] md:text-sm">
                      挑選喜歡的聖誕餅乾壓模，切換即可即時預覽厚實黏土立體感
                    </p>
                  </div>
                  <span className="text-xs font-medium text-[#2D5A4C] whitespace-nowrap">
                    目前選擇：{selectedShapeMeta.name}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2.5 md:gap-3.5">
                  {COOKIE_SHAPES.map((item) => {
                    const isSelected = shape === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectShape(item.id)}
                        className={`group flex min-h-[78px] flex-col items-center justify-center gap-1.5 rounded-2xl border-2 px-3 py-3 text-center transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2D5A4C] ${
                          isSelected
                            ? '-translate-y-0.5 border-[#C84B31] bg-[#FDF2EC] text-[#C84B31] shadow-[0_6px_16px_-4px_rgba(200,75,49,0.25)]'
                            : 'border-[#8C583A]/15 bg-[#FDF8F2] text-[#4A2E1E] hover:border-[#8C583A]/40 hover:bg-[#F7EEE3]'
                        }`}
                      >
                        <ShapeIcon
                          shape={item.id}
                          className={`h-7 w-7 transition-transform duration-150 group-hover:scale-105 ${
                            isSelected ? 'text-[#C84B31]' : 'text-[#8C583A]'
                          }`}
                        />
                        <span className="font-display text-sm font-bold whitespace-nowrap md:text-base">
                          {item.name}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between gap-4 pt-1">
                  <span className="hidden text-xs text-[#8C583A] sm:inline">
                    {selectedShapeMeta.subtitle}
                  </span>
                  <button
                    type="button"
                    onClick={handleEnterOven}
                    className="ml-auto inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl bg-[#C84B31] px-6 py-2.5 font-display text-sm font-bold text-[#FDF8F2] shadow-[0_8px_20px_-6px_rgba(200,75,49,0.55)] transition-all duration-150 hover:bg-[#A93B24] active:translate-y-0.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2D5A4C] md:text-base"
                  >
                    <Flame className="h-4 w-4" />
                    <span>進入烤箱</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 2: Oven Baking & Color Control */}
            {step === 'bake' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#FDF0E4] text-[#C84B31]">
                      <Flame className="h-5 w-5" />
                    </span>
                    <div>
                      <h2 className="font-display text-lg font-bold text-[#4A2E1E] md:text-xl">
                        步驟 2：烤箱烘烤上色
                      </h2>
                      <p className="text-xs text-[#8C583A]">
                        調整火候滑桿，即時觀察餅乾從生麵團轉為金黃酥脆
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className="inline-block h-5 w-5 rounded-full border border-[#4A2E1E]/20 shadow-inner"
                      style={{ backgroundColor: bakedColorHex }}
                      aria-hidden="true"
                    />
                    <span className="font-display text-lg font-bold tabular-nums text-[#C84B31]">
                      {bakeLevel}%
                    </span>
                  </div>
                </div>

                <div className="space-y-2 rounded-2xl border border-[#8C583A]/10 bg-[#FDF8F2] p-3.5">
                  <div className="flex items-center justify-between text-xs font-medium text-[#8C583A]">
                    <label htmlFor="bake-level-slider">
                      烘烤程度 (0% ~ 100%)
                    </label>
                    <span className="font-semibold text-[#4A2E1E]">
                      {bakeStageLabel}
                    </span>
                  </div>

                  <input
                    id="bake-level-slider"
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={bakeLevel}
                    onChange={(e) => setBakeLevel(Number(e.target.value))}
                    className="bake-slider"
                  />

                  <div className="flex items-center justify-between pt-0.5 text-[11px] font-medium text-[#8C583A]">
                    <button
                      type="button"
                      onClick={() => setBakeLevel(0)}
                      className="inline-flex items-center gap-1 hover:text-[#4A2E1E]"
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full border border-[#8C583A]/30"
                        style={{ backgroundColor: BAKE_COLOR_RAW }}
                      />
                      <span>0% 生麵團</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setBakeLevel(50)}
                      className="inline-flex items-center gap-1 hover:text-[#4A2E1E]"
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full border border-[#8C583A]/30"
                        style={{ backgroundColor: BAKE_COLOR_GOLDEN }}
                      />
                      <span>50% 金黃酥脆</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setBakeLevel(100)}
                      className="inline-flex items-center gap-1 hover:text-[#4A2E1E]"
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full border border-[#8C583A]/30"
                        style={{ backgroundColor: BAKE_COLOR_DARK }}
                      />
                      <span>100% 深焙微焦</span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setStep('shape')}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-[#8C583A]/25 bg-[#FDF8F2] px-4 py-2 text-sm font-medium text-[#4A2E1E] transition-colors hover:bg-[#F5ECE0] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2D5A4C]"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      <span>更換造型</span>
                    </button>

                    {motionSupported &&
                      motionPermissionNeeded &&
                      !motionActive && (
                        <button
                          type="button"
                          onClick={handleRequestMotionPermission}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-[#2D5A4C]/30 bg-[#EEF5F2] px-3.5 py-2 text-xs font-semibold text-[#2D5A4C] transition-colors hover:bg-[#E1EDE8] whitespace-nowrap shrink-0"
                        >
                          <Smartphone className="h-3.5 w-3.5" />
                          <span>啟用輕甩出爐感應</span>
                        </button>
                      )}

                    {motionActive && (
                      <span className="hidden items-center gap-1 text-xs text-[#8C583A] sm:inline-flex">
                        <Smartphone className="h-3.5 w-3.5 text-[#2D5A4C]" />
                        <span>支援手機輕甩出爐</span>
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleFinishBaking(false)}
                    className="ml-auto inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl bg-[#2D5A4C] px-6 py-2.5 font-display text-sm font-bold text-[#FDF8F2] shadow-[0_8px_20px_-6px_rgba(45,90,76,0.5)] transition-all duration-150 hover:bg-[#214439] active:translate-y-0.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C84B31] md:text-base"
                  >
                    <BellRing className="h-4 w-4" />
                    <span>完成出爐</span>
                  </button>
                </div>
              </div>
            )}

            {/* STEP 2.5: Fresh Out of the Oven */}
            {step === 'baked_ready' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#2D5A4C] md:text-xl">
                      叮咚！聖誕餅乾香噴噴出爐囉
                    </h2>
                    <p className="mt-0.5 text-xs text-[#8C583A] md:text-sm">
                      {shakeTriggered
                        ? '已透過輕甩動作完成出爐！'
                        : '餅乾已冷卻定型，現在可以進入糖霜擠花彩繪階段。'}
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5 rounded-2xl border border-[#8C583A]/15 bg-[#FDF8F2] px-3.5 py-2">
                    <span
                      className="h-5 w-5 rounded-full border border-[#4A2E1E]/20"
                      style={{ backgroundColor: bakedColorHex }}
                      aria-hidden="true"
                    />
                    <span className="text-xs font-medium text-[#4A2E1E] whitespace-nowrap">
                      {selectedShapeMeta.name} · 烘烤{' '}
                      <span className="font-bold tabular-nums">
                        {bakeLevel}%
                      </span>
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setStep('bake')}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-[#8C583A]/25 bg-[#FDF8F2] px-4 py-2 text-sm font-medium text-[#4A2E1E] transition-colors hover:bg-[#F5ECE0] whitespace-nowrap shrink-0"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      <span>回烤箱微調</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setStep('shape')}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-[#8C583A]/25 bg-[#FDF8F2] px-4 py-2 text-sm font-medium text-[#4A2E1E] transition-colors hover:bg-[#F5ECE0] whitespace-nowrap shrink-0"
                    >
                      <span>重選造型</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleProceedToIcing}
                    className="ml-auto inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl bg-[#C84B31] px-6 py-2.5 font-display text-sm font-bold text-[#FDF8F2] shadow-[0_8px_20px_-6px_rgba(200,75,49,0.5)] transition-all duration-150 hover:bg-[#A93B24] active:translate-y-0.5 whitespace-nowrap shrink-0 md:text-base"
                  >
                    <Palette className="h-4 w-4" />
                    <span>下一步：進入糖霜裝飾</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 3: 3D Surface Icing, Piped Cream, Sugar Charms & Sprinkle Studio */}
            {step === 'icing' && (
              <div className="space-y-3">
                {/* Header + Compact Undo / Clear Controls */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#2D5A4C] md:text-xl">
                      步驟 3：3D 糖霜與聖誕造型裝飾
                    </h2>
                    <p className="mt-0.5 text-xs text-[#8C583A]">
                      {icingMode === 'orbit'
                        ? '目前為旋轉檢視模式，拖曳可 360° 欣賞立體糖霜、花邊奶油與糖片厚度'
                        : toolTab === 'icing'
                          ? '在餅乾表面塗抹流暢糖霜，細線適合勾邊、粗線適合大面積填色'
                          : toolTab === 'cream'
                            ? '拖曳擠出立體花邊奶油，或點擊「沿邊緣擠一圈花邊」自動滾邊'
                            : '選取糖片款式後點擊餅乾表面即可貼上，也可隨機點綴或撒上糖珠'}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleUndoIcing}
                      disabled={icingStrokeCount === 0}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[#8C583A]/25 bg-[#FDF8F2] px-2.5 py-1 text-xs font-bold text-[#4A2E1E] transition-colors hover:bg-[#F5ECE0] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
                    >
                      <Undo2 className="h-3.5 w-3.5" />
                      <span>復原</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleClearIcing}
                      disabled={icingStrokeCount === 0}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[#C84B31]/30 bg-[#FDF2EC] px-2.5 py-1 text-xs font-bold text-[#C84B31] transition-colors hover:bg-[#FBE5DA] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>清除全部</span>
                    </button>
                  </div>
                </div>

                {/* 3-Tab Tool Selector + Quick Metadata */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div
                    role="tablist"
                    aria-label="裝飾工具分頁"
                    className="flex items-center gap-1 rounded-2xl border border-[#8C583A]/15 bg-[#FDF8F2] p-1"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={toolTab === 'icing'}
                      onClick={() => {
                        setToolTab('icing');
                        setIcingMode('paint');
                      }}
                      className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 py-1 text-xs font-bold transition-colors whitespace-nowrap shrink-0 md:text-sm ${
                        toolTab === 'icing'
                          ? 'bg-[#C84B31] text-[#FDF8F2] shadow-sm'
                          : 'text-[#4A2E1E] hover:bg-[#F5ECE0]'
                      }`}
                    >
                      <span>🖌️ 糖霜畫筆</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={toolTab === 'cream'}
                      onClick={() => {
                        setToolTab('cream');
                        setIcingMode('paint');
                      }}
                      className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 py-1 text-xs font-bold transition-colors whitespace-nowrap shrink-0 md:text-sm ${
                        toolTab === 'cream'
                          ? 'bg-[#C84B31] text-[#FDF8F2] shadow-sm'
                          : 'text-[#4A2E1E] hover:bg-[#F5ECE0]'
                      }`}
                    >
                      <span>🧁 花邊奶油</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={toolTab === 'toppings'}
                      onClick={() => {
                        setToolTab('toppings');
                        setIcingMode('paint');
                      }}
                      className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 py-1 text-xs font-bold transition-colors whitespace-nowrap shrink-0 md:text-sm ${
                        toolTab === 'toppings'
                          ? 'bg-[#C84B31] text-[#FDF8F2] shadow-sm'
                          : 'text-[#4A2E1E] hover:bg-[#F5ECE0]'
                      }`}
                    >
                      <span>❄️ 糖片與糖珠</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2 text-xs font-medium text-[#8C583A]">
                    <span
                      className="inline-block h-3.5 w-3.5 rounded-full border border-[#4A2E1E]/25"
                      style={{ backgroundColor: bakedColorHex }}
                      aria-hidden="true"
                    />
                    <span className="whitespace-nowrap">
                      {selectedShapeMeta.name} · 烤色 {bakeLevel}%
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums whitespace-nowrap">
                      裝飾 {icingStrokeCount} 次
                    </span>
                  </div>
                </div>

                {/* TAB 1: Royal Icing Brush */}
                {toolTab === 'icing' && (
                  <div className="flex flex-col gap-3 rounded-2xl border border-[#8C583A]/12 bg-[#FDF8F2] p-3.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-[#8C583A] whitespace-nowrap">
                        糖霜色選
                      </span>
                      <div
                        role="radiogroup"
                        aria-label="選擇糖霜顏色"
                        className="flex flex-wrap items-center gap-1.5"
                      >
                        {ICING_COLORS.map((colorItem) => {
                          const isSelected = icingColor === colorItem.hex;
                          return (
                            <button
                              key={colorItem.id}
                              type="button"
                              role="radio"
                              aria-checked={isSelected}
                              onClick={() => handleSelectIcingColor(colorItem.hex)}
                              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-2xl border-2 px-2.5 py-1 text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                                isSelected
                                  ? '-translate-y-0.5 border-[#C84B31] bg-white text-[#4A2E1E] shadow-sm'
                                  : 'border-[#8C583A]/15 bg-[#FFFBF6] text-[#8C583A] hover:border-[#8C583A]/35'
                              }`}
                            >
                              <span
                                className="h-4 w-4 rounded-full border border-[#4A2E1E]/25 shadow-inner shrink-0"
                                style={{ backgroundColor: colorItem.hex }}
                                aria-hidden="true"
                              />
                              <span>{colorItem.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-[#8C583A] whitespace-nowrap">
                        擠花口徑
                      </span>
                      <div
                        role="group"
                        aria-label="選擇筆刷粗細"
                        className="flex items-center gap-1 rounded-xl border border-[#8C583A]/15 bg-[#FFFBF6] p-1"
                      >
                        <button
                          type="button"
                          aria-pressed={icingBrushSize === 'fine'}
                          onClick={() => {
                            setIcingBrushSize('fine');
                            setIcingMode('paint');
                          }}
                          className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                            icingBrushSize === 'fine'
                              ? 'bg-[#2D5A4C] text-[#FDF8F2]'
                              : 'text-[#4A2E1E] hover:bg-[#F5ECE0]'
                          }`}
                        >
                          <span
                            className={`h-2 w-2 rounded-full ${
                              icingBrushSize === 'fine'
                                ? 'bg-[#FDF8F2]'
                                : 'bg-[#8C583A]'
                            }`}
                            aria-hidden="true"
                          />
                          <span>細線勾邊</span>
                        </button>
                        <button
                          type="button"
                          aria-pressed={icingBrushSize === 'thick'}
                          onClick={() => {
                            setIcingBrushSize('thick');
                            setIcingMode('paint');
                          }}
                          className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                            icingBrushSize === 'thick'
                              ? 'bg-[#2D5A4C] text-[#FDF8F2]'
                              : 'text-[#4A2E1E] hover:bg-[#F5ECE0]'
                          }`}
                        >
                          <span
                            className={`h-3.5 w-3.5 rounded-full ${
                              icingBrushSize === 'thick'
                                ? 'bg-[#FDF8F2]'
                                : 'bg-[#8C583A]'
                            }`}
                            aria-hidden="true"
                          />
                          <span>粗線填色</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 2: Piped Cream Border (Scallop Lace & Auto Edge) */}
                {toolTab === 'cream' && (
                  <div className="space-y-2.5 rounded-2xl border border-[#8C583A]/12 bg-[#FDF8F2] p-3.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-[#8C583A] whitespace-nowrap">
                        奶油色選
                      </span>
                      <div
                        role="radiogroup"
                        aria-label="選擇奶油顏色"
                        className="flex flex-wrap items-center gap-1.5"
                      >
                        {CREAM_COLORS.map((colorItem) => {
                          const isSelected = creamColor === colorItem.hex;
                          return (
                            <button
                              key={colorItem.id}
                              type="button"
                              role="radio"
                              aria-checked={isSelected}
                              onClick={() => handleSelectCreamColor(colorItem.hex)}
                              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-2xl border-2 px-2.5 py-1 text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                                isSelected
                                  ? '-translate-y-0.5 border-[#C84B31] bg-white text-[#4A2E1E] shadow-sm'
                                  : 'border-[#8C583A]/15 bg-[#FFFBF6] text-[#8C583A] hover:border-[#8C583A]/35'
                              }`}
                            >
                              <span
                                className="h-4 w-4 rounded-full border border-[#4A2E1E]/25 shadow-inner shrink-0"
                                style={{ backgroundColor: colorItem.hex }}
                                aria-hidden="true"
                              />
                              <span>{colorItem.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-[#8C583A] whitespace-nowrap">
                          花邊樣式
                        </span>
                        <div
                          role="group"
                          aria-label="選擇花邊奶油樣式"
                          className="flex items-center gap-1 rounded-xl border border-[#8C583A]/15 bg-[#FFFBF6] p-1"
                        >
                          <button
                            type="button"
                            aria-pressed={creamStyle === 'scallop'}
                            onClick={() => {
                              setCreamStyle('scallop');
                              setIcingMode('paint');
                            }}
                            className={`inline-flex min-h-[36px] items-center rounded-lg px-2.5 py-1 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                              creamStyle === 'scallop'
                                ? 'bg-[#2D5A4C] text-[#FDF8F2]'
                                : 'text-[#4A2E1E] hover:bg-[#F5ECE0]'
                            }`}
                          >
                            <span>波浪蕾絲邊</span>
                          </button>
                          <button
                            type="button"
                            aria-pressed={creamStyle === 'shell'}
                            onClick={() => {
                              setCreamStyle('shell');
                              setIcingMode('paint');
                            }}
                            className={`inline-flex min-h-[36px] items-center rounded-lg px-2.5 py-1 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                              creamStyle === 'shell'
                                ? 'bg-[#2D5A4C] text-[#FDF8F2]'
                                : 'text-[#4A2E1E] hover:bg-[#F5ECE0]'
                            }`}
                          >
                            <span>立體貝殼邊</span>
                          </button>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={handleAutoCreamBorder}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-2xl border-2 border-[#D99B26]/50 bg-[#FFF5DA] px-4 py-1.5 text-xs font-bold text-[#7A4B0E] shadow-sm transition-all hover:bg-[#FCEAC0] active:translate-y-0.5 whitespace-nowrap shrink-0 md:text-sm"
                      >
                        <span>✨ 沿邊緣擠一圈花邊</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* TAB 3: Sugar Charms & Festive Sprinkles */}
                {toolTab === 'toppings' && (
                  <div className="space-y-2.5 rounded-2xl border border-[#8C583A]/12 bg-[#FDF8F2] p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="mr-0.5 text-xs font-semibold text-[#8C583A] whitespace-nowrap">
                          造型糖片
                        </span>
                        <div
                          role="radiogroup"
                          aria-label="選擇聖誕造型糖片"
                          className="flex flex-wrap items-center gap-1.5"
                        >
                          {SUGAR_CHARMS.map((charm) => {
                            const isSelected = selectedCharm === charm.id;
                            return (
                              <button
                                key={charm.id}
                                type="button"
                                role="radio"
                                aria-checked={isSelected}
                                onClick={() => {
                                  setSelectedCharm(charm.id);
                                  setIcingMode('paint');
                                  if (soundEnabled) playClayTap();
                                }}
                                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-2xl border-2 px-3 py-1 text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                                  isSelected
                                    ? '-translate-y-0.5 border-[#C84B31] bg-white text-[#4A2E1E] shadow-sm'
                                    : 'border-[#8C583A]/15 bg-[#FFFBF6] text-[#8C583A] hover:border-[#8C583A]/35'
                                }`}
                              >
                                <span aria-hidden="true">{charm.emoji}</span>
                                <span>{charm.name}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={handleScatterCharms}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-2xl border border-[#2D5A4C]/35 bg-[#EEF5F2] px-3.5 py-1 text-xs font-bold text-[#2D5A4C] transition-colors hover:bg-[#DFECE7] whitespace-nowrap shrink-0"
                      >
                        <span>✨ 隨機點綴幾片</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 border-t border-[#8C583A]/10 pt-2.5">
                      <button
                        type="button"
                        onClick={handleSprinkleCookie}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-2xl border-2 border-[#D99B26]/50 bg-[#FFF5DA] px-4 py-1.5 text-xs font-bold text-[#7A4B0E] shadow-sm transition-all hover:bg-[#FCEAC0] active:translate-y-0.5 whitespace-nowrap shrink-0"
                      >
                        <span>✨ 撒上聖誕糖珠</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleToggleShakeSprinkle}
                        aria-pressed={shakeSprinkleEnabled}
                        className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-2xl border px-3.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                          shakeSprinkleEnabled
                            ? 'border-[#2D5A4C] bg-[#EEF5F2] text-[#2D5A4C]'
                            : 'border-[#8C583A]/25 bg-[#FFFBF6] text-[#4A2E1E] hover:bg-[#F5ECE0]'
                        }`}
                      >
                        <span>
                          {shakeSprinkleEnabled
                            ? '📱 搖晃撒糖珠已開啟（點擊關閉）'
                            : '📱 開啟搖晃撒糖珠'}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                {shakeStatusMsg && (
                  <p className="text-xs font-medium text-[#C84B31]">
                    {shakeStatusMsg}
                  </p>
                )}

                {/* Bottom Progress Row */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#8C583A]/10 pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      setShakeSprinkleEnabled(false);
                      setStep('bake');
                    }}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-[#8C583A]/25 bg-[#FDF8F2] px-4 py-2 text-sm font-medium text-[#4A2E1E] transition-colors hover:bg-[#F5ECE0] whitespace-nowrap shrink-0"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    <span>回烤箱調整烤色</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleProceedToCard}
                    className="ml-auto inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl bg-[#C84B31] px-6 py-2.5 font-display text-sm font-bold text-[#FDF8F2] shadow-[0_8px_20px_-6px_rgba(200,75,49,0.5)] transition-all duration-150 hover:bg-[#A93B24] active:translate-y-0.5 whitespace-nowrap shrink-0 md:text-base"
                  >
                    <span>完成裝飾，去寫聖誕賀卡 ➡️</span>
                  </button>
                </div>
              </div>
            )}

            {/* STEP 4: Christmas Plate Showcase, Greeting Card Form, Gift Box Sealing & PNG Export */}
            {step === 'card' && (
              <div className="space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#2D5A4C] md:text-xl">
                      步驟 4：聖誕餐盤展示與封存賀卡
                    </h2>
                    <p className="mt-0.5 text-xs text-[#8C583A]">
                      寫下溫暖祝福，封存進專屬代碼禮盒給親友開箱，或直接下載聖誕紀念賀卡 PNG
                    </p>
                  </div>

                  <div className="flex items-center gap-2 text-xs font-medium text-[#8C583A]">
                    <span
                      className="inline-block h-4 w-4 rounded-full border border-[#4A2E1E]/25"
                      style={{ backgroundColor: bakedColorHex }}
                      aria-hidden="true"
                    />
                    <span className="whitespace-nowrap">
                      {selectedShapeMeta.name} · 烤色 {bakeLevel}%
                    </span>
                  </div>
                </div>

                {/* Hand-drawn Paper Card Input Area */}
                <div className="space-y-2.5 rounded-2xl border border-[#8C583A]/18 bg-[#FDF8F2] p-3.5 md:p-4">
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <label className="block space-y-1">
                      <span className="block text-xs font-bold text-[#8C583A]">
                        給誰 (To)
                      </span>
                      <input
                        type="text"
                        value={cardTo}
                        onChange={(e) => setCardTo(e.target.value)}
                        maxLength={24}
                        placeholder="親愛的朋友"
                        className="w-full rounded-xl border border-[#8C583A]/25 bg-white px-3 py-2 text-sm text-[#4A2E1E] placeholder:text-[#8C583A]/45 focus:border-[#C84B31] focus:outline-none"
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className="block text-xs font-bold text-[#8C583A]">
                        署名 (From)
                      </span>
                      <input
                        type="text"
                        value={cardFrom}
                        onChange={(e) => setCardFrom(e.target.value)}
                        maxLength={24}
                        placeholder="你的聖誕烘焙小精靈"
                        className="w-full rounded-xl border border-[#8C583A]/25 bg-white px-3 py-2 text-sm text-[#4A2E1E] placeholder:text-[#8C583A]/45 focus:border-[#2D5A4C] focus:outline-none"
                      />
                    </label>
                  </div>

                  <label className="block space-y-1">
                    <span className="block text-xs font-bold text-[#8C583A]">
                      聖誕祝福 (Message)
                    </span>
                    <textarea
                      rows={2}
                      value={cardMessage}
                      onChange={(e) => setCardMessage(e.target.value)}
                      maxLength={140}
                      placeholder={DEFAULT_CHRISTMAS_MESSAGE}
                      className="w-full resize-none rounded-xl border border-[#8C583A]/25 bg-white px-3 py-2 text-sm leading-relaxed text-[#4A2E1E] placeholder:text-[#8C583A]/45 focus:border-[#C84B31] focus:outline-none"
                    />
                  </label>
                </div>

                {sealNotice && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#2D5A4C]/25 bg-[#EEF5F2] px-3.5 py-2.5 text-xs text-[#2D5A4C]">
                    <p className="flex items-center gap-1.5 font-bold">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>{sealNotice}</span>
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopyActiveCode()}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[#2D5A4C]/30 bg-white px-2.5 py-1 text-xs font-bold text-[#2D5A4C] transition-colors hover:bg-[#DFECE7] whitespace-nowrap shrink-0"
                      >
                        {copiedCode ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>{copiedCode ? '已複製代碼' : `複製 ${activeCode}`}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleSwitchToUnboxPreview}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-[#2D5A4C] px-3 py-1 text-xs font-bold text-[#FDF8F2] transition-colors hover:bg-[#214439] whitespace-nowrap shrink-0"
                      >
                        <MailOpen className="h-3.5 w-3.5" />
                        <span>切換至開箱檢視</span>
                      </button>
                    </div>
                  </div>
                )}

                {exportSuccessMsg && (
                  <p className="flex items-center gap-1.5 text-xs font-bold text-[#2D5A4C]">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>{exportSuccessMsg}</span>
                  </p>
                )}

                {/* Action Row */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setIcingMode('paint');
                        setExportSuccessMsg(null);
                        setSealNotice(null);
                        setStep('icing');
                      }}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-[#8C583A]/25 bg-[#FDF8F2] px-3.5 py-2 text-xs font-medium text-[#4A2E1E] transition-colors hover:bg-[#F5ECE0] whitespace-nowrap shrink-0 md:text-sm"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      <span>返回繼續裝飾</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleResetStudio}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-[#8C583A]/25 bg-[#FDF8F2] px-3.5 py-2 text-xs font-medium text-[#4A2E1E] transition-colors hover:bg-[#F5ECE0] whitespace-nowrap shrink-0 md:text-sm"
                    >
                      <RotateCcw className="h-4 w-4" />
                      <span>再做一塊餅乾</span>
                    </button>
                  </div>

                  <div className="ml-auto flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadCard}
                      disabled={isExportingCard}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border-2 border-[#C84B31]/35 bg-[#FDF2EC] px-4 py-2 font-display text-xs font-bold text-[#C84B31] transition-colors hover:bg-[#FBE5DA] disabled:cursor-wait disabled:opacity-70 whitespace-nowrap shrink-0 md:text-sm"
                    >
                      <Download className="h-4 w-4" />
                      <span>
                        {isExportingCard
                          ? '正在繪製賀卡...'
                          : '下載聖誕紀念賀卡'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleSealCookieCard()}
                      disabled={isSealingCard}
                      className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl bg-[#2D5A4C] px-5 py-2.5 font-display text-sm font-bold text-[#FDF8F2] shadow-[0_8px_20px_-6px_rgba(45,90,76,0.5)] transition-all duration-150 hover:bg-[#214439] active:translate-y-0.5 disabled:cursor-wait disabled:opacity-70 whitespace-nowrap shrink-0 md:text-base"
                    >
                      <Gift className="h-4 w-4" />
                      <span>
                        {isSealingCard
                          ? '正在封存禮盒...'
                          : isCodeSealed
                            ? '🎁 更新禮盒封存內容'
                            : '🎁 封存進聖誕禮盒（儲存代碼）'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 5 (DUAL MODE): Unbox Sealed Christmas Cookie Gift Box */}
            {step === 'unbox' && (
              <div className="space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#2D5A4C] md:text-xl">
                      🎄 拆開聖誕禮盒（開箱檢視模式）
                    </h2>
                    <p className="mt-0.5 text-xs text-[#8C583A]">
                      已還原專屬代碼「{activeCode}」封存的 3D 餅乾造型、烘烤色與立體糖霜裝飾
                    </p>
                  </div>

                  <div className="flex items-center gap-2 text-xs font-medium text-[#8C583A]">
                    <span
                      className="inline-block h-4 w-4 rounded-full border border-[#4A2E1E]/25"
                      style={{ backgroundColor: bakedColorHex }}
                      aria-hidden="true"
                    />
                    <span className="whitespace-nowrap">
                      {selectedShapeMeta.name} · 烤色 {bakeLevel}%
                    </span>
                  </div>
                </div>

                {/* Hand-drawn Christmas Letter Card */}
                <article className="relative rounded-2xl border-2 border-dashed border-[#C84B31]/30 bg-[#FDF8F2] p-4 md:p-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#8C583A]/15 pb-2.5">
                    <p className="font-display text-sm font-bold text-[#C84B31] md:text-base">
                      給 {cardTo.trim() || '親愛的朋友'}：
                    </p>
                    {formattedSealedDate && (
                      <time
                        dateTime={sealedAt ?? undefined}
                        className="text-xs font-medium text-[#8C583A]"
                      >
                        封存日期：{formattedSealedDate}
                      </time>
                    )}
                  </div>

                  <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-[#4A2E1E] md:text-base">
                    {cardMessage.trim() || DEFAULT_CHRISTMAS_MESSAGE}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#8C583A]/12 pt-2.5">
                    <span className="text-xs font-medium text-[#2D5A4C]">
                      專屬禮盒代碼：{activeCode}
                    </span>
                    <p className="font-display text-sm font-bold text-[#2D5A4C]">
                      From {cardFrom.trim() || '你的聖誕烘焙小精靈'}
                    </p>
                  </div>
                </article>

                {exportSuccessMsg && (
                  <p className="flex items-center gap-1.5 text-xs font-bold text-[#2D5A4C]">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>{exportSuccessMsg}</span>
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-0.5">
                  <button
                    type="button"
                    onClick={handleBackToGate}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-[#8C583A]/25 bg-[#FDF8F2] px-4 py-2 text-xs font-medium text-[#4A2E1E] transition-colors hover:bg-[#F5ECE0] whitespace-nowrap shrink-0 md:text-sm"
                  >
                    <KeyRound className="h-4 w-4" />
                    <span>輸入其他代碼</span>
                  </button>

                  <div className="ml-auto flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadCard}
                      disabled={isExportingCard}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border-2 border-[#C84B31]/35 bg-[#FDF2EC] px-4 py-2 font-display text-xs font-bold text-[#C84B31] transition-colors hover:bg-[#FBE5DA] disabled:cursor-wait disabled:opacity-70 whitespace-nowrap shrink-0 md:text-sm"
                    >
                      <Download className="h-4 w-4" />
                      <span>
                        {isExportingCard
                          ? '正在匯出賀卡...'
                          : '📥 下載這張聖誕賀卡 (PNG)'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleReplyCookie}
                      className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl bg-[#2D5A4C] px-5 py-2.5 font-display text-sm font-bold text-[#FDF8F2] shadow-[0_8px_20px_-6px_rgba(45,90,76,0.5)] transition-all duration-150 hover:bg-[#214439] active:translate-y-0.5 whitespace-nowrap shrink-0 md:text-base"
                    >
                      <Sparkles className="h-4 w-4" />
                      <span>✨ 產生新代碼，製作回禮餅乾</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </section>
      )}
    </div>
  );
}
