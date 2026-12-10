import {
  DocumentsBreadcrumb,
  DocumentsFilters,
  DocumentsHeader,
  DocumentsSidebar,
  DocumentsTable,
  PreviewDialog,
  ShareDialog,
  UploadDropzone,
  VersionsDialog,
  useStudentDocuments,
} from '@/features/student-documents';

export function DocumentsPage() {
  const model = useStudentDocuments();

  return (
    <div className="space-y-6">
      <DocumentsHeader model={model} />

      <UploadDropzone model={model} />

      {/* Main Content Grid */}
      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        {/* Sidebar */}
        <DocumentsSidebar model={model} />

        {/* Main Content */}
        <div className="space-y-4">
          {/* Breadcrumb */}
          <DocumentsBreadcrumb model={model} />

          {/* Search & Filters */}
          <DocumentsFilters model={model} />

          <DocumentsTable model={model} />
        </div>
      </div>

      <ShareDialog model={model} />

      <VersionsDialog model={model} />

      {/* Preview Dialog */}
      <PreviewDialog model={model} />
    </div>
  );
}
