import {
  BrowserRouter as Router,
  Routes,
  Route,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { useRef, useState, useEffect } from "react";

import MainVisual from "./components/MainVisual";
import Header from "./components/Header";
import MainCards from "./components/MainCards";
import ReviewSection from "./components/ReviewSection";
import ListingTable from "./components/ListingTable";
import InquirySection from "./components/InquirySection";
import Footer, { FOOTER_BLOCK_MIN_HEIGHT_PX } from "./components/Footer";
import LoginPage from "./pages/LoginPage";
import SignupPage from "./pages/SignupPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import KakaoCallback from "./pages/KakaoCallback";
import TransferorView from "./pages/TransferorView";
import AcceptorView from "./pages/AcceptorView";
import PriceView from "./pages/PriceView";
import InquiryView from "./pages/InquiryView";
import ReviewView from "./pages/ReviewView";
import DirectionsView from "./pages/DirectionsView";
import NoticeView from "./pages/NoticeView_new";
import LiveBackground from "./components/LiveBackground_new";
import FloatingCircleMenu from "./components/FloatingCircleMenu";
import { attachSessionExpiryGuards } from "./lib/authSession";
import { recordVisit } from "./lib/visitApi";

const VIEW_MODES = new Set([
  "transferor",
  "acceptor",
  "price",
  "inquiry",
  "review",
  "directions",
  "notice",
]);

/** 콘텐츠가 짧아 스크롤 reveal 시 푸터가 잘리는 페이지 */
const PINNED_FOOTER_VIEW_MODES = new Set(["inquiry", "price", "notice"]);

function AppContent() {
  const location = useLocation();
  const navigate = useNavigate();
  const isAuthPage = ["/login", "/signup", "/forgot-password"].includes(location.pathname);
  const hasAutoLoggedOutRef = useRef(false);

  const [headerState, setHeaderState] = useState("default");
  const [hasScrolledOnce, setHasScrolledOnce] = useState(false);
  const [viewMode, setViewMode] = useState(null);
  const [isAnimating, setIsAnimating] = useState(false);
  const [isReturning, setIsReturning] = useState(false);
  const [isPageTransition, setIsPageTransition] = useState(false);
  const [footerRevealProgress, setFooterRevealProgress] = useState(0);

  const mainCardsRef = useRef(null);
  const inquiryTriggerRef = useRef(null);

  useEffect(() => {
    // 메인페이지에서만 Observer 작동
    if (viewMode) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (hasScrolledOnce) {
          setHeaderState(!entry.isIntersecting ? "scrolled" : "default");
        }
      },
      {
        threshold: 0.01,
        rootMargin: "-250px 0px 0px 0px",
      }
    );

    if (mainCardsRef.current) observer.observe(mainCardsRef.current);
    return () => observer.disconnect();
  }, [hasScrolledOnce, viewMode]);

  useEffect(() => {
    // 메인페이지에서만 Observer 작동
    if (viewMode) return;

    const inquiryObserver = new IntersectionObserver(
      ([entry]) => {
        if (hasScrolledOnce) {
          setHeaderState(entry.isIntersecting ? "default" : "scrolled");
        }
      },
      { threshold: 0.2 }
    );

    if (inquiryTriggerRef.current) inquiryObserver.observe(inquiryTriggerRef.current);
    return () => inquiryObserver.disconnect();
  }, [hasScrolledOnce, viewMode]);

  useEffect(() => {
    // 메인페이지에서만 스크롤 이벤트 작동
    if (viewMode) return;

    const handleScroll = () => {
      if (!hasScrolledOnce) setHasScrolledOnce(true);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [hasScrolledOnce, viewMode]);

  useEffect(() => {
    // 서브페이지(viewMode)에서는 스크롤 위치에 따라 헤더 색상 전환
    if (!viewMode) return;

    const handleViewModeHeader = () => {
      setHeaderState(window.scrollY > 120 ? "scrolled" : "default");
    };

    handleViewModeHeader();
    window.addEventListener("scroll", handleViewModeHeader, { passive: true });
    return () => window.removeEventListener("scroll", handleViewModeHeader);
  }, [viewMode]);

  useEffect(() => {
    // 서브페이지(viewMode) 하단 근처에서 footer가 아래에서 위로 서서히 나타남
    if (!viewMode) return;

    if (PINNED_FOOTER_VIEW_MODES.has(viewMode)) {
      setFooterRevealProgress(1);
      return;
    }

    const revealDistance = 220;
    const updateFooterReveal = () => {
      const scrollBottom = window.scrollY + window.innerHeight;
      const fullHeight = document.documentElement.scrollHeight;
      const distanceToBottom = Math.max(0, fullHeight - scrollBottom);
      const rawProgress = (revealDistance - distanceToBottom) / revealDistance;
      const scrollable = fullHeight > window.innerHeight + 16;
      const clampedProgress =
        !scrollable || distanceToBottom <= 8
          ? 1
          : Math.min(1, Math.max(0, rawProgress));
      setFooterRevealProgress(clampedProgress);
    };

    updateFooterReveal();
    window.addEventListener("scroll", updateFooterReveal, { passive: true });
    window.addEventListener("resize", updateFooterReveal);
    return () => {
      window.removeEventListener("scroll", updateFooterReveal);
      window.removeEventListener("resize", updateFooterReveal);
    };
  }, [viewMode]);

  useEffect(() => {
    if (!viewMode) {
      setFooterRevealProgress(0);
    }
  }, [viewMode]);

  const handleNavigate = (mode) => {
    window.dispatchEvent(
      new CustomEvent("app:navigate", {
        detail: { mode },
      })
    );

    if (mode === "home") {
      if (viewMode) {
        window.history.pushState({ viewMode: null }, "", window.location.pathname);
      }
      console.log("[Front] Starting return animation");
      setIsReturning(true);
      setIsAnimating(true); // 반대로 내려가게 하기 위해 추가
      setHeaderState("default"); // 즉시 headerState 초기화

      setTimeout(() => {
        console.log("[Front] Return animation complete, clearing viewMode");
        setViewMode(null);
        setIsReturning(false);
        setIsAnimating(false);
        setIsPageTransition(false);
        setHasScrolledOnce(false);
        setHeaderState("default");
        window.scrollTo({ top: 0, behavior: "auto" });
      }, 700);
      return;
    }

    if (!VIEW_MODES.has(mode)) return;

    if (mode === viewMode) return;

    window.history.pushState({ viewMode: mode }, "", window.location.pathname);

    // 메인페이지에서 다른 페이지로 이동하는 경우
    if (!viewMode) {
      console.log("[Front] Starting navigation from main to:", mode);
      setIsAnimating(true);
      setViewMode(mode);

      setTimeout(() => {
        setIsAnimating(false);
      }, 100);
    } 
    // 다른 페이지에서 다른 페이지로 이동하는 경우
    else {
      console.log("[Front] Starting page transition from", viewMode, "to:", mode);
      setIsPageTransition(true);
      
      setTimeout(() => {
        setViewMode(mode);
        setIsPageTransition(false);
      }, 250);
    }
  };

  useEffect(() => {
    // 메인 복귀 직후 간헐적으로 scrolled 상태가 남는 문제 방지
    if (!viewMode && window.scrollY <= 4) {
      setHeaderState("default");
    }
  }, [viewMode]);

  useEffect(() => {
    if (location.pathname !== "/") return;

    const stateMode = window.history.state?.viewMode;
    const normalizedMode = VIEW_MODES.has(stateMode) ? stateMode : null;
    window.history.replaceState({ viewMode: normalizedMode }, "", window.location.pathname);

    if (normalizedMode !== viewMode) {
      setViewMode(normalizedMode);
      setIsAnimating(false);
      setIsReturning(false);
      setIsPageTransition(false);
      if (!normalizedMode) {
        setHasScrolledOnce(false);
        setHeaderState("default");
      }
    }

    const handlePopState = (event) => {
      const nextMode = VIEW_MODES.has(event.state?.viewMode) ? event.state.viewMode : null;
      setViewMode(nextMode);
      setIsAnimating(false);
      setIsReturning(false);
      setIsPageTransition(false);

      if (!nextMode) {
        setHasScrolledOnce(false);
        setHeaderState("default");
        window.scrollTo({ top: 0, behavior: "auto" });
      }
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [location.pathname, viewMode]);

  useEffect(() => {
    // 로그인/회원가입 페이지로 이동하면 메인 내부 뷰 상태를 정리
    if (location.pathname !== "/") {
      setViewMode(null);
      setIsAnimating(false);
      setIsReturning(false);
      setIsPageTransition(false);
      setFooterRevealProgress(0);
      setHeaderState("default");
    }
  }, [location.pathname]);

  useEffect(() => {
    if (window.__hanyangVisitRecorded) return;
    window.__hanyangVisitRecorded = true;
    recordVisit();
  }, []);

  useEffect(() => {
    const isLoggedIn = sessionStorage.getItem("isLoggedIn") === "true";
    if (!isLoggedIn) return;

    hasAutoLoggedOutRef.current = false;
    const cleanup = attachSessionExpiryGuards(navigate, hasAutoLoggedOutRef);
    return cleanup;
  }, [location.pathname, navigate]);

  const showFloatingMenu =
    !isAuthPage && !location.pathname.startsWith("/auth/");

  const pinFooterToViewport =
    viewMode != null && PINNED_FOOTER_VIEW_MODES.has(viewMode);

  return (
    <div className="relative isolate bg-[#EBEAF3] min-h-screen font-sans text-gray-900">
      <LiveBackground />
      {!isAuthPage && <Header colorType={headerState} onNavigate={handleNavigate} />}
      {showFloatingMenu && (
        <FloatingCircleMenu
          onNavigateDirections={() => handleNavigate("directions")}
        />
      )}

      <main className={showFloatingMenu && !viewMode ? "pb-36 md:pb-0" : ""}>
        <Routes>
          <Route
            path="/"
            element={
              <>
                {!viewMode && <div className="h-28 md:h-0" />}
                {!viewMode && <MainVisual />}
                <div className="w-full transition-all duration-700 ease-in-out">
                  {viewMode ? (
                    <div className="w-full min-h-screen flex flex-col">
                      {/* Header spacer */}
                      <div className="h-20"></div>
                      {/* Purple section - 애니메이션으로 높이가 변함 */}
                      <div className={`transition-all duration-700 ease-out ${
                        isAnimating ? 'h-72' : 'h-16'
                      }`}></div>
                      {/* Content section with two-stage animation */}
                      <div className="bg-[#fafaf5] w-full rounded-tr-[5rem] flex-1 flex flex-col relative overflow-visible">
                        <div
                          className={`flex min-h-0 w-full flex-1 flex-col transition-all duration-700 ease-out relative z-10 ${
                            isReturning
                              ? "transform translate-y-full opacity-0"
                              : isAnimating
                                ? "transform translate-y-full opacity-100"
                                : "transform translate-y-0 opacity-100"
                          }`}
                          style={{
                            backgroundColor: "#fafaf5",
                            borderTopRightRadius: "5rem",
                          }}
                          onTransitionEnd={() => {
                            if (isReturning) {
                              console.log("[Front] Return transition completed");
                            }
                          }}
                        >
                          <div className="flex min-h-0 flex-1 flex-col">
                            <div className="flex-1 px-4 pt-10">
                              <div className={`transition-opacity duration-250 ease-in-out ${
                                isPageTransition ? 'opacity-0' : 'opacity-100'
                              }`}>
                                {viewMode === "transferor" && <TransferorView />}
                                {viewMode === "acceptor" && <AcceptorView />}
                                {viewMode === "price" && <PriceView />}
                                {viewMode === "inquiry" && <InquiryView />}
                                {viewMode === "review" && <ReviewView />}
                                {viewMode === "directions" && <DirectionsView />}
                                {viewMode === "notice" && <NoticeView onNavigate={handleNavigate} />}
                              </div>
                            </div>
                            {!pinFooterToViewport && (
                              <div
                                className="w-full shrink-0"
                                style={{
                                  marginTop: `${16 * footerRevealProgress}px`,
                                  maxHeight:
                                    footerRevealProgress >= 1
                                      ? FOOTER_BLOCK_MIN_HEIGHT_PX
                                      : FOOTER_BLOCK_MIN_HEIGHT_PX * footerRevealProgress,
                                  opacity: footerRevealProgress,
                                  transform: `translateY(${8 * (1 - footerRevealProgress)}px)`,
                                  pointerEvents:
                                    footerRevealProgress > 0.05 ? "auto" : "none",
                                  overflow:
                                    footerRevealProgress >= 1 ? "visible" : "hidden",
                                  transition:
                                    "max-height 240ms ease-out, opacity 220ms ease-out, transform 280ms ease-out, margin-top 260ms ease-out",
                                }}
                              >
                                <Footer />
                              </div>
                            )}
                          </div>
                        </div>
                        {pinFooterToViewport && (
                          <div className="relative z-20 mt-auto w-full shrink-0">
                            <Footer />
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="transform">
                      <div className="bg-[#fafaf5] rounded-tr-[3rem] md:rounded-tr-[5rem] shadow-[0_4px_12px_rgba(0,0,0,0.2)] px-4 md:px-10 pt-24 md:pt-40 pb-10 md:pb-16 w-full relative overflow-visible">
                      <div
                        className="relative z-10 mx-auto -mt-8 mb-6 w-[95%] md:absolute md:-top-20 md:mb-0 md:w-auto md:left-1/2 md:-translate-x-1/2"
                        ref={mainCardsRef}
                      >
                          <MainCards onNavigate={handleNavigate} />
                        </div>
                        <ReviewSection onViewAll={() => handleNavigate("review")} />
                        <ListingTable onNavigate={handleNavigate} />
                      </div>
                      <InquirySection onNavigate={handleNavigate} />
                      <div ref={inquiryTriggerRef} className="h-[0px] invisible pointer-events-none" />
                    </div>
                  )}
                </div>
              </>
            }
          />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/auth/kakao/callback" element={<KakaoCallback />} />
        </Routes>
      </main>

      {!isAuthPage && !viewMode && (
        <div className="w-full">
          <Footer />
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <Router>
      <AppContent />
    </Router>
  );
}
