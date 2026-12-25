/* ALPACA TOOLS 앱 상세페이지 공통 렌더러
 * 각 tools/{id}.html에서 window.APP_ID와 window.APP_CONTENT를 정의한 뒤
 * 이 스크립트를 불러오면 apps.json/notice.json을 읽어 페이지를 렌더링합니다.
 */
(function(){
  const APP_ID=window.APP_ID||"";
  const APP_CONTENT=window.APP_CONTENT||{};
  const $=selector=>document.querySelector(selector);

  function escapeHtml(value){
    return String(value??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/\"/g,"&quot;").replace(/'/g,"&#039;");
  }
  /* features/usage 항목은 기본적으로 텍스트로 이스케이프합니다.
   * <strong> 같은 서식이 필요한 항목만 {html:"..."} 형식으로 HTML을 그대로 넣을 수 있습니다. */
  function inlineHtml(value){
    if(value&&typeof value==="object"&&typeof value.html==="string")return value.html;
    return escapeHtml(value);
  }
  function renderExtraSection(section){
    return `<section class="detail-section"><h2>${escapeHtml(section.title||"")}</h2><div class="detail-content">${section.html||""}</div></section>`;
  }
  function formatDate(value){return value?String(value).replace(/-/g,"."):"-";}
  function categoryName(category){return ({work:"업무",life:"생활",dev:"개발자"})[category]||category||"-";}
  function platformName(platform){return ({web:"Web",windows:"Windows"})[platform]||platform||"-";}
  function getPrimaryAction(app){
    if(app.platform==="web"&&app.url)return{text:"바로 열기 ↗",url:app.url};
    if(app.platform==="windows"&&app.downloadUrl)return{text:"다운로드 ↗",url:app.downloadUrl};
    return null;
  }
  function getRelatedApps(app,allApps){return allApps.filter(item=>item.id!==app.id&&item.category===app.category).slice(0,3);}
  function getFallbackHref(item){return item.repoUrl||item.url||item.downloadUrl||item.github||"../tools.html";}
  function getToolPageIds(allApps){return new Set((allApps||[]).map(item=>item.id).filter(Boolean));}
  function getRelatedLink(item,toolPageIds){
    if(toolPageIds.has(item.id))return{href:`./${encodeURIComponent(item.id)}.html`,internal:true};
    return{href:getFallbackHref(item),internal:false};
  }

  /*
   * 아이콘 처리 규칙
   * 1. 이미지 파일/이미지 URL이면 <img>로 표시합니다.
   * 2. 그 외의 값은 이모지/특수문자로 보고 텍스트 아이콘으로 표시합니다.
   * 따라서 apps.json에서 assets/icons/ac.ico와 🧮가 함께 사용되어도 오류가 없습니다.
   */
  function isImageIcon(icon){
    return /^(https?:\/\/|data:image\/)/i.test(icon)||/\.(png|jpe?g|gif|webp|svg|ico)(\?.*)?$/i.test(icon);
  }
  function getIconHtml(app){
    const icon=String(app.icon||"").trim();
    if(!icon)return `<div class="app-icon app-icon-emoji" aria-hidden="true">🛠️</div>`;
    if(isImageIcon(icon)){
      const src=/^(https?:\/\/|data:image\/)/i.test(icon)?icon:`../${icon.replace(/^\.\//,"")}`;
      return `<img class="app-icon" src="${escapeHtml(src)}" alt="${escapeHtml(app.name)} 아이콘" onerror="this.style.display='none';">`;
    }
    return `<div class="app-icon app-icon-emoji" role="img" aria-label="${escapeHtml(app.name)} 아이콘">${escapeHtml(icon)}</div>`;
  }

  function renderPage(app,allApps,notices){
    const primary=getPrimaryAction(app);
    const primaryButton=primary?`<a class="app-button primary" href="${escapeHtml(primary.url)}" target="_blank" rel="noopener">${escapeHtml(primary.text)}</a>`:"";
    const githubButton=app.github?`<a class="app-button" href="${escapeHtml(app.github)}" target="_blank" rel="noopener">GitHub ↗</a>`:"";
    const secondaryDownloadButton=app.downloadUrl&&app.platform!=="windows"?`<a class="app-button" href="${escapeHtml(app.downloadUrl)}" target="_blank" rel="noopener">다운로드 ↗</a>`:"";
    const introTitle=APP_CONTENT.introTitle||"앱 소개";
    const intro=APP_CONTENT.intro||"";
    const featuresHtml=(APP_CONTENT.features||[]).map(feature=>`<article class="feature-card"><h3>${inlineHtml(feature.title)}</h3><p>${inlineHtml(feature.description)}</p></article>`).join("");
    const usageHtml=(APP_CONTENT.usage||[]).map(step=>`<li>${inlineHtml(step)}</li>`).join("");
    const extraSections=Array.isArray(APP_CONTENT.extraSections)?APP_CONTENT.extraSections:[];
    const extraBeforeEnvironment=extraSections.filter(section=>section&&section.placement==="beforeEnvironment").map(renderExtraSection).join("");
    const extraAfterEnvironment=extraSections.filter(section=>!(section&&section.placement==="beforeEnvironment")).map(renderExtraSection).join("");
    const noticesHtml=notices.length?notices.map(notice=>`<a class="notice-item" href="${escapeHtml(notice.url)}" target="_blank" rel="noopener"><span class="notice-date">${escapeHtml(formatDate(notice.date))}</span><span class="notice-title">${escapeHtml(notice.title)}</span><span class="notice-arrow">↗</span></a>`).join(""):`<div class="notice-empty">아직 등록된 관련 공지사항이 없습니다.</div>`;
    const toolPageIds=getToolPageIds(allApps);
    const relatedHtml=getRelatedApps(app,allApps).map(item=>{const link=getRelatedLink(item,toolPageIds);return `<a class="related-card" href="${escapeHtml(link.href)}" ${link.internal?'target="_self"':'target="_blank" rel="noopener"'}><h3>${escapeHtml(item.name)}</h3><p>${escapeHtml(item.description||"")}</p></a>`;}).join("");
    const additionalHtml=APP_CONTENT.additional?`<section class="detail-section"><h2>추가 안내</h2><div class="detail-content">${APP_CONTENT.additional}</div></section>`:"";

    $("#app-detail").innerHTML=`
      <div class="wrap">
        <div class="breadcrumb" aria-label="현재 위치"><a href="../index.html">ALPACA TOOLS</a><span class="breadcrumb-separator">›</span><a href="../tools.html">모든 도구</a><span class="breadcrumb-separator">›</span><span>${escapeHtml(app.name)}</span></div>
        <section class="app-hero">
          ${getIconHtml(app)}
          <div class="app-hero-content">
            <h1>${escapeHtml(app.name)}</h1>
            <p class="app-description">${escapeHtml(app.description||"")}</p>
            <div class="app-meta"><span class="app-meta-item">${escapeHtml(categoryName(app.category))}</span><span class="app-meta-item">${escapeHtml(platformName(app.platform))}</span><span class="app-meta-item">v${escapeHtml(app.version||"-")}</span><span class="app-meta-item">${escapeHtml(formatDate(app.updatedAt))} 업데이트</span></div>
          </div>
        </section>
        <div class="app-actions">${primaryButton}${githubButton}${secondaryDownloadButton}${app.repoUrl?`<a class="app-button" href="${escapeHtml(app.repoUrl)}" target="_blank" rel="noopener">소개 글 ↗</a>`:""}</div>
        <section class="detail-section"><h2>${escapeHtml(introTitle)}</h2><div class="detail-content">${intro}</div></section>
        <section class="detail-section"><h2>주요 기능</h2><div class="feature-grid">${featuresHtml}</div></section>
        <section class="detail-section"><h2>사용 방법</h2><ol class="steps">${usageHtml}</ol></section>
        ${extraBeforeEnvironment}
        <section class="detail-section"><h2>실행 환경</h2><div class="environment"><div class="environment-item"><span class="environment-label">플랫폼</span><span class="environment-value">${escapeHtml(platformName(app.platform))}</span></div><div class="environment-item"><span class="environment-label">버전</span><span class="environment-value">v${escapeHtml(app.version||"-")}</span></div><div class="environment-item"><span class="environment-label">최근 업데이트</span><span class="environment-value">${escapeHtml(formatDate(app.updatedAt))}</span></div></div></section>
        ${extraAfterEnvironment}
        ${additionalHtml}
        <section class="detail-section"><h2>관련 공지사항</h2><div class="notice-list">${noticesHtml}</div></section>
        <section class="detail-section"><h2>관련 도구</h2><div class="related-grid">${relatedHtml||'<div class="detail-content"><p>같은 카테고리의 관련 도구가 없습니다.</p></div>'}</div></section>
        <div class="bottom-cta"><h2>${escapeHtml(app.name)} 바로 사용하기</h2><div class="app-actions">${primaryButton}</div></div>
        <a class="back-link" href="../tools.html">← 도구 목록으로 돌아가기</a>
      </div>`;
  }

  async function loadJson(path){const response=await fetch(path);if(!response.ok)throw new Error(`${path} 불러오기 실패`);return response.json();}
  async function loadData(){
    try{
      const [appsData,noticesData]=await Promise.all([loadJson("../apps.json"),loadJson("../notice.json")]);
      const allApps=Array.isArray(appsData)?appsData:(appsData.apps||[]);
      const allNotices=Array.isArray(noticesData)?noticesData:(noticesData.notices||[]);
      const app=allApps.find(item=>item.id===APP_ID);
      if(!app)throw new Error(`apps.json에서 "${APP_ID}" 앱을 찾을 수 없습니다.`);
      const relatedNotices=allNotices.filter(notice=>notice.appId===APP_ID).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
      renderPage(app,allApps,relatedNotices);
    }catch(error){
      console.error(error);
      $("#app-detail").innerHTML=`<div class="wrap"><div class="error-message">앱 정보를 불러오지 못했습니다.<small>${escapeHtml(error.message)}</small></div></div>`;
    }
  }
  loadData();
})();
