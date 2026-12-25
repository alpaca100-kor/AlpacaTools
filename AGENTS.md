# AlpacaTools Development Guide

## Project
ALPACA TOOLS는 업무와 일상생활에 도움이 되는 웹 애플리케이션과
Windows 프로그램을 제공하는 프로젝트이다.

## General Rules
- 기존 디자인을 임의로 변경하지 않는다.
- style.css의 기존 디자인 시스템을 우선 사용한다.
- HTML/CSS/JavaScript는 별도 프레임워크 없이 작성한다.
- 모바일 반응형을 지원한다.
- 기존 기능을 삭제하지 않는다.

## Data
- apps.json은 앱 목록의 기준 데이터이다.
- notice.json은 공지사항의 기준 데이터이다.
- tips.json은 정보와 팁 글 목록의 기준 데이터이다.
- 앱 식별자는 apps.json의 id를 사용한다.

## Tools
- 앱 상세 페이지는 `tools/{id}.html` 형식을 사용한다.
- 상세 페이지가 없는 경우 `repoUrl`을 사용하며, `detail.js`는 `apps.json`의 `id`로 내부 링크를 생성하므로 새 앱 추가 시 `apps.json` 등록과 `tools/{id}.html` 생성을 함께 진행한다.

## UI
- index.html은 한 페이지에 6개 앱을 표시한다.
- tools.html은 한 페이지에 10개 앱을 표시한다.
- notice.html은 한 페이지에 10개 공지를 표시한다.
- tips.html은 한 페이지에 10개 글을 표시한다.

## Important
파일을 수정하기 전에 관련 HTML, JSON, CSS 구조를 확인한다.
기존 기능을 삭제하거나 임의로 변경하지 않는다.

## apps.json Rules
- apps.json의 `apps` 배열은 각 항목의 `id`를 기준으로 오름차순 정렬한다.
- 정렬은 대소문자를 구분하지 않는 알파벳순으로 적용한다. ID의 대소문자 표기는 기존 값을 유지한다.
- 앱을 추가하거나 ID를 변경한 경우 배열 전체의 정렬 상태와 ID 중복 여부를 확인한다.
- 기존 앱 항목의 필드 구조를 유지한다. 현재 표준 필드는 `id`, `name`, `description`, `icon`, `category`, `platform`, `version`, `updatedAt`, `url`, `downloadUrl`, `repoUrl`, `tags`, `github`이다.
- 선택 사항이거나 해당하지 않는 URL 값은 빈 문자열 대신 `null`을 사용하고, `tags`는 배열로 유지한다.
- `updatedAt`은 `YYYY-MM-DD` 형식을 사용한다.
- 앱 ID는 상세 페이지 파일명 `tools/{id}.html` 및 관련 스크립트에서 사용하는 식별자이므로, 요청 없이 기존 ID를 변경하지 않는다.
- 수정 후 JSON 파싱, 필수 필드, 중복 ID, 날짜 형식 및 ID 오름차순을 검증한다.

## Tool Detail Pages
- 일반 루트 페이지용 템플릿은 루트 `page-template.html`이고, 앱 상세 페이지용 템플릿은 `tools/page-template.html`이다. 둘을 혼동하지 않는다.
- 새 앱 상세 페이지는 `tools/page-template.html`을 복사해 `tools/{id}.html`로 만든다.
- 공통 스타일과 렌더링 로직은 `tools/detail.css`와 `tools/detail.js`에서 관리한다. 개별 `{id}.html` 파일에 인라인 `<style>`이나 자체 `loadData`/`renderPage` 함수를 중복 복사하지 않고, `../style.css`, `./detail.css`, `./detail.js`를 불러온다.
- 각 상세 페이지는 `<!--#include header-->`, `<main id="app-detail">`, `<!--#include footer-->`, 고유한 `<title>`·`<meta name="description">`, 그리고 `window.APP_ID`와 `window.APP_CONTENT`만 정의한다.
- `window.APP_ID`는 반드시 해당 앱의 `apps.json` 항목에 있는 `id`와 정확히 일치시킨다.
- 상단 버튼(`바로 열기 ↗` · `다운로드 ↗` · `GitHub ↗` · `소개 글 ↗`), 실행 환경, 관련 공지사항, 관련 도구(`apps.json` 전체 `id` 기준), 하단 CTA(`{app.name} 바로 사용하기`)는 `tools/detail.js`가 자동으로 생성한다. 개별 페이지에서 임의로 중복 하드코딩하지 않는다.
- `window.APP_CONTENT`의 선택 필드:
  - `introTitle`: 앱 소개 섹션의 `<h2>` 제목(기본값 `"앱 소개"`).
  - `extraSections`: 커스텀 섹션 배열 `[{ title, html, placement }]`. `placement: "beforeEnvironment"`면 실행 환경 앞, 기본은 실행 환경 뒤(추가 안내 앞)에 배치된다.
  - `features`·`usage` 항목은 기본 문자열이며 자동 이스케이프된다. `<strong>` 등 인라인 HTML 서식이 필요한 항목만 `{ html: "..." }` 형태로 작성한다.
- 상세 페이지의 설명과 기능은 실제 앱의 코드 또는 공식 소개 자료를 확인해 작성하며, 지원하지 않는 기능이나 보안·개인정보 관련 동작을 추측해 단정하지 않는다.
- 사용자가 특정 파일만 수정하도록 지정한 경우, 관련 없는 파일(특히 `apps.json`)은 함께 변경하지 않는다.

## Tips Page Rules
- 정보와 팁 목록 페이지는 `tips.html`, 글 데이터는 `tips.json`에서 관리한다. 페이지를 수정하기 전에 두 파일의 데이터 구조와 동작을 함께 확인한다.
- `tips.json`은 `categories` 배열과 `tips` 배열로 구성한다. 각 글 항목은 `title`, `category`, `url`, `date` 필드를 사용한다.
- 새 글을 추가할 때 제목, 분류, 티스토리 글 URL, 게시 날짜를 정확하게 입력하고, 기존 항목의 필드 구조를 유지한다.
- `date`는 `YYYY-MM-DD` 형식을 사용한다. 목록은 `tips.html`에서 날짜 내림차순(최신 글 우선)으로 표시되며, 번호는 표시 순서에 따라 자동 계산되므로 JSON에 번호 필드를 추가하지 않는다.
- 글의 `category`는 가능한 한 `categories` 배열에 정의된 분류를 사용한다. 새 분류가 필요하면 표시 순서와 명칭을 검토한 뒤 `categories`에도 반영한다.
- `tips.html`의 검색, 분류 필터, 페이지네이션, URL 쿼리 파라미터(`category`, `page`, `q`), 브라우저 뒤로 가기 동작을 임의로 제거하거나 깨뜨리지 않는다.
- 글 제목 링크는 티스토리의 해당 글로 연결되며 새 탭에서 열리도록 기존 동작(`target="_blank"`, `rel="noopener"`)을 유지한다.
- 목록은 현재 페이지당 10개 글을 표시한다. 페이지 크기를 변경하려면 관련 요구사항을 확인하고 기존 UI와 동작을 함께 점검한다.
- 정보와 팁 페이지를 수정할 때 기존 공통 헤더·푸터, `style.css` 디자인 시스템, 모바일 반응형 레이아웃을 유지한다.
- `tips.json`을 수정한 뒤 JSON 파싱, 필수 필드, 날짜 형식, URL 및 분류 일관성을 확인한다. 요청 범위에 없는 글이나 분류는 임의로 삭제하거나 이름을 변경하지 않는다.
