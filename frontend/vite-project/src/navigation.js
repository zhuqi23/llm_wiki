import { markRaw } from 'vue'
import ChatView from './views/ChatView.vue'
import WikiView from './views/WikiView.vue'
import SourcesView from './views/SourcesView.vue'
import GraphView from './views/GraphView.vue'
import ConflictsView from './views/ConflictsView.vue'

/**
 * 左侧导航菜单定义：五个菜单对应右侧五个视图
 * 顺序：对话 / Wiki / 原始资料 / 关系图 / 冲突
 */
export const NAV_ITEMS = [
  {
    id: 'chat',
    label: '对话',
    title: '对话',
    subtitle: '基于知识页的冲突感知 RAG 问答，回答并列呈现争议双方与来源',
    component: markRaw(ChatView),
  },
  {
    id: 'wiki',
    label: 'Wiki',
    title: 'Wiki 知识页',
    subtitle: 'Agent 增量维护的知识页，含「争议与冲突」小节与变更历史',
    component: markRaw(WikiView),
  },
  {
    id: 'sources',
    label: '原始资料',
    title: '原始资料',
    subtitle: '上传文档并自动入队，由 Agent 解析、提取声明并增量写入 Wiki',
    component: markRaw(SourcesView),
  },
  {
    id: 'graph',
    label: '关系图',
    title: '关系图',
    subtitle: '双层知识图谱：来源 → 知识页的派生关系与红色冲突边',
    component: markRaw(GraphView),
  },
  {
    id: 'conflicts',
    label: '冲突',
    title: '冲突',
    subtitle: '冲突列表、证据对比与人工复核裁决',
    badge: 2,
    component: markRaw(ConflictsView),
  },
]
